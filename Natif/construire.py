"""Reproduction des deux images de test pour le simulateur. Aucune écriture matérielle."""
import os,subprocess,struct,json,hashlib,functools,operator
from pathlib import Path
base=Path(__file__).resolve().parent
tools=Path(os.environ.get('RISCV_BIN',str(Path.home()/'Library/Arduino15/packages/esp32/tools/esp-rv32/2601/bin')))
for name,ram,flash,chip,boot in [('esp32c61',0x40800000,0x42010020,20,0),('esp32s31',0x2f000000,0x40018020,32,8192)]:
 d=base/name
 import tempfile
 with tempfile.TemporaryDirectory() as work:
  path=Path(work)
  (path/'ram.ld').write_text('ENTRY(entry) SECTIONS { . = '+hex(ram)+'; .text : { *(.start) *(.text*) *(.rodata*) *(.srodata*) } }')
  subprocess.run([tools/'riscv32-esp-elf-gcc','-march=rv32im','-mabi=ilp32','-Os','-ffreestanding','-nostdlib','-fno-pic','-msmall-data-limit=0','-Wl,--no-relax','-T',path/'ram.ld',base/'boucle.c','-D'+name[5:].upper(),'-o',path/'a.elf'],check=True)
  subprocess.run([tools/'riscv32-esp-elf-objcopy','-O','binary',path/'a.elf',path/'payload'],check=True)
  code=(path/'payload').read_bytes()
 assert len(code)<0x7000
 meta=struct.pack('<II8x32s32s16s16s32s32sHHBB74x',0xabcd5432,0,b'0.9',b'OC-GPIO',b'',b'',b'OC-SRAM',hashlib.sha256(code).digest(),0,199,15,3)
 assert len(meta)==256
 head=struct.pack('<BBBBIB3xHBHH4xB',233,3,2,31,ram,238,chip,0,100 if not boot else 0,199 if not boot else 99,1)
 data=bytearray(head)
 crc=239
 for addr,payload in [(flash,meta),(ram,code.ljust(0x8000-256-16,b'\0')),(flash-0x10000 if not boot else 0x40000020,b'\x13\0\0\0'*8)]:
  data.extend(struct.pack('<II',addr,len(payload)))
  data.extend(payload)
  crc=functools.reduce(operator.xor,payload,crc)
 data.extend(bytes((15-len(data))%16)+bytes([crc]))
 data.extend(hashlib.sha256(data).digest())
 prefix=(d/'boot-partitions.bin').read_bytes()
 assert len(prefix)==65536 and prefix[boot]==233 and prefix[32768:32770]==b'\xaaP'
 (d/'application.bin').write_bytes(data)
 (d/'firmware.bin').write_bytes(prefix+data)
 print(name,len(code),len(data),hex(ram))
