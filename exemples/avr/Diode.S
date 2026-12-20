; ATmega328P 16 MHz, Arduino Uno ou Nano. PB5 = D13.
.global main
main:
  sbi 4,5
cycle:
  sbi 3,5
  ldi r18,41
outer:
  ldi r25,255
  ldi r24,255
inner:
  sbiw r24,1
  brne inner
  dec r18
  brne outer
  rjmp cycle
