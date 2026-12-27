// Registres de l'ATmega328P. Le même texte passe dans avr-g++ (registres.hex) et dans le studio.
// Chaque valeur dite est connue d'avance par la fiche technique : voir tests/registres.cjs.
#include <avr/io.h>
#include <avr/interrupt.h>
#include <avr/sleep.h>
#include <avr/wdt.h>

#ifdef ARDUINO
void dire(unsigned v) { Serial.println(v); }
void ouvrir() { Serial.begin(9600); TCCR0A = 0; TCCR1A = 0; TCCR1B = 0; TCCR2A = 0; TCCR2B = 0; ADCSRA = 0; }
void vider() { Serial.flush(); }
#else
void lettre(char c) { while (!(UCSR0A & _BV(UDRE0))) { } UDR0 = c; }
void dire(unsigned v) { char t[6]; unsigned char n = 0; do { t[n++] = '0' + v % 10; v /= 10; } while (v); while (n) lettre(t[--n]); lettre('\n'); }
void ouvrir() { UBRR0 = 103; UCSR0B = _BV(TXEN0); sei(); }
void vider() { }
#endif

volatile unsigned tops = 0, fronts = 0, groupe = 0, debord = 0, chien = 0, mesure = 0;
ISR(TIMER1_COMPA_vect) { tops++; }
ISR(TIMER2_OVF_vect) { debord++; }
ISR(INT0_vect) { fronts++; }
ISR(PCINT2_vect) { groupe++; }
ISR(WDT_vect) { chien++; }
ISR(ADC_vect) { mesure = ADC; }

void armer(uint8_t duree) {
  cli();
  wdt_reset();
  WDTCSR |= _BV(WDCE) | _BV(WDE);
  WDTCSR = _BV(WDIE) | duree;
  sei();
}
void arreter() {
  cli();
  wdt_reset();
  WDTCSR |= _BV(WDCE) | _BV(WDE);
  WDTCSR = 0;
  sei();
}

void setup() {
  ouvrir();
  // Ports : écrire, relire, inverser par PINx.
  DDRD = 0b11111110;
  PORTD = 0xA2;
  dire(PIND & 0xF2);
  PIND = _BV(PD7) | _BV(PD4);
  dire(PORTD);

  // INT0 sur un front montant de la broche 2, produit par la carte elle-même.
  PORTD &= ~_BV(PD2);
  EICRA = _BV(ISC01) | _BV(ISC00);
  EIFR = _BV(INTF0);
  EIMSK = _BV(INT0);
  for (uint8_t i = 0; i < 5; i++) { PORTD |= _BV(PD2); PORTD &= ~_BV(PD2); }
  EIMSK = 0;
  dire(fronts);

  // PCINT2 : les deux fronts de la broche 5 comptent, la broche 6 n'est pas surveillée.
  PORTD &= ~_BV(PD5);
  PCMSK2 = _BV(PCINT21);
  PCIFR = _BV(PCIF2);
  PCICR = _BV(PCIE2);
  for (uint8_t i = 0; i < 3; i++) { PORTD ^= _BV(PD5); PORTD ^= _BV(PD6); PORTD ^= _BV(PD5); }
  PCICR = 0;
  dire(groupe);

  // Compteur 1 en CTC à 1 kHz : 100 tops, pendant que le compteur 2 déborde toutes les 4,096 ms.
  TCNT2 = 0;
  TIFR2 = _BV(TOV2);
  TIMSK2 = _BV(TOIE2);
  TCCR1B = _BV(WGM12);
  OCR1A = 249;
  TCNT1 = 0;
  TIMSK1 = _BV(OCIE1A);
  TCCR2B = _BV(CS22) | _BV(CS21);
  TCCR1B |= _BV(CS11) | _BV(CS10);
  while (tops < 100) { }
  TCCR1B = 0;
  TCCR2B = 0;
  dire(tops);
  dire(debord);

  // Drapeau lu sans interruption : 200 comparaisons de 1 ms.
  TIMSK1 = 0;
  TIFR1 = _BV(OCF1A);
  TCNT1 = 0;
  TCCR1B = _BV(WGM12) | _BV(CS11) | _BV(CS10);
  unsigned n = 0;
  while (n < 200) { loop_until_bit_is_set(TIFR1, OCF1A); TIFR1 = _BV(OCF1A); n++; }
  TCCR1B = 0;
  dire(TCNT1 < 20);

  // Référence interne de 1,1 V mesurée face au 5 V, avec l'interruption de l'ADC.
  ADMUX = _BV(REFS0) | 14;
  ADCSRA = _BV(ADEN) | _BV(ADIE) | _BV(ADPS2) | _BV(ADPS1) | _BV(ADPS0);
  ADCSRA |= _BV(ADSC);
  while (ADCSRA & _BV(ADSC)) { }
  dire(mesure);
  ADCSRA = 0;

  // Veille power-down : le chien de garde réveille au bout de 250 ms, et le compteur 1 n'a pas avancé.
  vider();
  TCCR1A = 0;
  TCNT1 = 0;
  armer(_BV(WDP2));
  set_sleep_mode(SLEEP_MODE_PWR_DOWN);
  TCCR1B = _BV(CS12) | _BV(CS10);
  sleep_mode();
  TCCR1B = 0;
  dire(chien);
  dire(TCNT1 < 40);

  // Veille idle : le même compteur avance de 3906 pas en 250 ms.
  TIMSK1 = 0;
  TIMSK2 = 0;
  armer(_BV(WDP2));
  set_sleep_mode(SLEEP_MODE_IDLE);
  TCNT1 = 0;
  TCCR1B = _BV(CS12) | _BV(CS10);
  while (chien < 2) sleep_mode();
  TCCR1B = 0;
  unsigned pas = TCNT1;
  dire(pas > 3880 && pas < 3930);
  arreter();
  dire(9999);
}

void loop() { }

#ifndef ARDUINO
int main() { setup(); for (;;) loop(); }
#endif
