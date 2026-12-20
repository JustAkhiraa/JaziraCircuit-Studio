from machine import Pin
from time import sleep, ticks_ms

button = Pin(4, Pin.IN, Pin.PULL_UP)
led = Pin(15, Pin.OUT)
avant = 1
sortie = 0
candidat = 1
depuis = ticks_ms()
while True:
    etat = button.value()
    if etat != candidat:
        candidat = etat
        depuis = ticks_ms()
    if ticks_ms() - depuis >= 35:
        if avant == 1 and candidat == 0:
            sortie = 1 - sortie
            led.value(sortie)
        avant = candidat
    sleep(0.005)
