from machine import Pin
from time import sleep
import dht

capteur = dht.DHT22(Pin(27))
led = Pin(15, Pin.OUT)
led.off()

while True:
    sleep(2)
    try:
        capteur.measure()
        temp = capteur.temperature()
        hum = capteur.humidity()
        temp_f = temp * 9 / 5 + 32
        print("Temp : %3.1f °C" % temp)
        print("Temp : %3.1f °F" % temp_f)
        print("Humidité : %3.1f %%" % hum)
        if temp > 26:
            led.on()
        elif temp < 24:
            led.off()
    except OSError:
        print("Erreur DHT22")
