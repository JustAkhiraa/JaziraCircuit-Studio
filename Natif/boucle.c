// Diagnostic de simulation uniquement. Entrée directe en SRAM après le chargeur ESP-IDF.
#ifdef S31
#define MUX 0x20582000u
#define GPIO 0x20583000u
#define SEL 0xafc
#define UART 0x2038a000u
#define NAME "S31"
#else
#define MUX 0x60090000u
#define GPIO 0x60091000u
#define SEL 0xadc
#define UART 0x60000000u
#define NAME "C61"
#endif
#define REG(a) (*(volatile unsigned *)(a))
static void spin(unsigned n){while(n--)__asm__ volatile ("nop");}
static void say(const char *s){while(*s){ REG(UART)=*s++; spin(12000); }}
__attribute__((noreturn,section(".start"))) void entry(void){
 REG(MUX+8)=0x1a00;REG(MUX+16)=0x1a00;
 REG(GPIO+SEL)=0x500;
 REG(GPIO+0x3c)=16;
 REG(GPIO+0x38)=4;
 for(;;){
  REG(GPIO+8)=4;spin(250000);
  int hi=(REG(GPIO+0x64)>>4)&1;
  REG(GPIO+12)=4;spin(250000);
  int lo=(REG(GPIO+0x64)>>4)&1;
  if(hi&&!lo)REG(GPIO+8)=4;
  say("OC " NAME " GPIO2>4=");
  say(hi?"1":"0");say(lo?"1\r\n":"0\r\n");
  spin(4000000);
 }
}
