// JaziraCircuit. Le générateur remplit le bloc de données, jamais les instructions WASM.
#include "wokwi-api.h"
typedef struct {
  char tag[8];
  uint32_t kind, count, length, loop, param;
  char names[64][24];
  uint8_t modes[64];
  uint32_t program[256][3];
} config_t;
static volatile config_t conf = {.kind=0,.count=42,.length=6,.loop=2,.param=0,.names={"t0_3V3","t1_GPIO0","t2_GPIO1","t3_GPIO2","t4_GPIO3","t5_GPIO4","t6_GPIO5","t7_GPIO6","t8_GPIO7","t9_GPIO8","t10_GPIO9","t11_GPIO10","t12_GPIO11","t13_GPIO12","t14_GPIO13","t15_GPIO14","t16_GPIO15","t17_GPIO16","t18_GPIO17","t19_GPIO18","t20_GPIO19","b0_GND","b1_GPIO20","b2_GPIO21","b3_GPIO22","b4_GPIO23","b5_GPIO24","b6_GPIO25","b7_GPIO26","b8_GPIO27","b9_GPIO28","b10_GPIO29","b11_GPIO30","b12_GPIO31","b13_GPIO32","b14_GPIO33","b15_GPIO34","b16_GPIO35","b17_GPIO36","b18_GPIO37","b19_GPIO38","b20_GPIO39"},.modes={17,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0},.program={{4,1},{1,5,1},{2,5,1},{3,500},{2,5,0},{3,500}}};
static pin_t pins[64];
static int pc, position, previous;
static float charge;
static timer_t timer;
static buffer_t screen;
static uint32_t pixels[16*8];

static void show(int n) {
  for(int i=0;i<128;i++) pixels[i]=(i%16 < n)?0xff88e444:0xff31211a;
  buffer_write(screen,0,pixels,sizeof pixels);
}
static void run(void *unused) {
  for(int n=0;n<512;n++) {
    if(pc>=conf.length) pc=conf.loop;
    if(pc>=conf.length) return;
    volatile uint32_t *ins=conf.program[pc++];
    uint32_t op=ins[0], a=ins[1], b=ins[2];
    if(op==3){timer_start(timer,a*1000,false);return;}
    if(op==4){pc=a;continue;}
    if(a>=conf.count) return;
    if(op==1) pin_mode(pins[a],b);
    if(op==2) pin_write(pins[a],b);
    if(op==5 || op==6) { if(pin_read(pins[a])!=(op-5))pc=b; }
    if(op==7 && b<conf.count) pin_write(pins[a],pin_read(pins[b]));
  }
  timer_start(timer,1000,false);
}
#define R(i) pin_read(pins[i])
static void update(void *u,pin_t id,uint32_t v){
  if(conf.kind==1){
    int a=R(0),b=R(1),k=conf.param;
    pin_write(pins[2], k==0?!a:k==1?(a&&b):k==2?(a||b):a^b);
    return;
  }
  int powered=R(0)&&!R(1);
  if(conf.kind==2)pin_write(pins[3],powered&&R(2));
  if(conf.kind==3) {
    int direction=powered&&R(4)?(int)R(2)-(int)R(3):0;
    show(direction==1?16:direction==-1?8:0);
  }
  if(conf.kind==4){
    int step=R(2);
    if(powered&&step&&!previous)position=(position+(R(3)?1:15))%16;
    previous=step;
    show(powered?position+1:0);
  }
}
static void integrate(void *unused){
  float input=3.3f*((int)R(0)-(int)R(1));
  charge+=(input-charge)*(1000.0f/(1000.0f+conf.param));
  show((int)(charge*16/3.3f+0.5f));
}
void chip_init(void) {
  for(unsigned i=0;i<conf.count&&i<64;i++)
    pins[i]=pin_init((const char*)conf.names[i],conf.modes[i]);
  if(conf.kind>=3){
    uint32_t w=16,h=8;
    screen=framebuffer_init(&w,&h);
    if(w!=16||h!=8)return;
  }
  if(conf.kind==0||conf.kind==5){
    timer_config_t cfg={.callback=conf.kind?integrate:run};
    timer=timer_init(&cfg);
    if(conf.kind)timer_start(timer,1000,true);
    else run(0);
  }else{
    pin_watch_config_t watch={.edge=BOTH,.pin_change=update};
    for(int i=0;i<conf.count;i++) if(conf.modes[i]==INPUT)pin_watch(pins[i],&watch);
    update(0,0,0);
  }
}
