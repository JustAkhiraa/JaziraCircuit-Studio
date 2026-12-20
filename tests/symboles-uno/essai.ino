// Programme d'essai des symboles : aucun code Arduino, seulement la puce.
#include <avr/io.h>
#include <avr/interrupt.h>
struct Reglage { uint8_t duree; int16_t ecart; float gain; };
enum Etat : uint8_t { REPOS, MARCHE = 4 };
volatile uint16_t tours = 0;
volatile int8_t signe = -3;
volatile Etat etat = REPOS;
char nom[8] = "essai";
Reglage reglage = {7, -250, 1.5f};
int16_t mesures[3] = {10, -20, 30};
volatile uint32_t fronts = 0;

ISR(TIMER0_OVF_vect) {
  fronts++;
}

__attribute__((noinline)) void attendre(uint8_t n) {
  while (n--)
    for (volatile uint8_t i = 0; i < 100; i++);
}

__attribute__((noinline)) void allumer(bool oui) {
  if (oui) PORTB |= 1 << 5;
  else PORTB &= ~(1 << 5);
  attendre(reglage.duree);
}

class Compteur {
 public:
  int16_t total = 0;
  __attribute__((noinline)) void ajouter(int16_t n) { total += n; }
};
Compteur compteur;

int main() {
  DDRB |= 1 << 5;
  TCCR0B = 3;
  TIMSK0 = 1;
  sei();
  for (;;) {
    etat = MARCHE;
    allumer(true);
    etat = REPOS;
    allumer(false);
    compteur.ajouter(mesures[tours % 3]);
    tours++;
  }
}
