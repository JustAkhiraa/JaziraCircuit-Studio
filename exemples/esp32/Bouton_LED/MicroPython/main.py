from machine import Pin
from time import sleep

led = Pin(15, Pin.OUT)
button = Pin(4, Pin.IN, Pin.PULL_UP)

while True:
    if button.value() == 0:
        led.on()
    else:
        led.off()
    sleep(0.1)
