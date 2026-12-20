from machine import Pin, I2C, PWM
import onewire, ds18x20, time
bus = I2C(0, sda=Pin(4), scl=Pin(5))
print(bus.scan())
s = PWM(Pin(7), freq=50, duty=77)
therm = ds18x20.DS18X20(onewire.OneWire(Pin(6)))
ids = therm.scan()
print(len(ids))
therm.convert_temp()
time.sleep_ms(800)
print(therm.read_temp(ids[0]))
while True:
    time.sleep(1)
