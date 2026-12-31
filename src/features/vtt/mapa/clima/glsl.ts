/**
 * Base comum dos sombreadores do clima.
 *
 * Tudo é medido em "px de prancheta": o mundo do mapa (`TAM` = 26, 1 m =
 * √3·TAM) vezes 1,06, a escala em que o clima foi desenhado e aprovado.
 * `uVw` é o retângulo que a tela mostra e `uCx` é a cena inteira, os dois
 * nessa medida. Arrastar o mapa só muda `uVw`: poça, onda e nuvem ficam
 * presas ao chão.
 */

/** Ruído de gradiente com hash inteiro: sem padrão repetido mesmo longe da origem. */
export const RUIDO = `
uint hu(uint x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
float h1(uint a,uint b){return float(hu(a*1973u+hu(b*9277u+26699u))&0xffffffu)/16777215.;}
vec2 g2(vec2 p){uvec2 i=uvec2(ivec2(p)+ivec2(32768));uint h=hu(i.x*1973u+hu(i.y*9277u+26699u));return vec2(float(h&0xffffu),float(h>>16))/32767.5-1.;}
float gn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(g2(i),f),dot(g2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g2(i+vec2(0,1)),f-vec2(0,1)),dot(g2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
const mat2 M=mat2(1.6,1.2,-1.2,1.6);
float fb(vec2 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*gn(p);p=M*p+3.1;a*=.5;}return s;}
`;

/** A cena: r = coberto, g = coisa em pé (objeto). Fora da borda não chove. */
export const CENA = `uniform vec4 uVw,uCx;uniform sampler2D uM;
vec4 mapa(vec2 X){vec2 p=(X-uCx.xy)/uCx.zw;return p.x<0.||p.y<0.||p.x>1.||p.y>1.?vec4(1.,0.,0.,1.):textureLod(uM,p,0.);}
`;

export const CABECA = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
${RUIDO}${CENA}`;

/** Um triângulo que cobre a tela. `q` vai de 0 a 1 a partir do canto de cima; `X` é o ponto no mapa. */
export const TELA = `out vec2 q;out vec2 X;void main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);q=vec2(v.x*.5+.5,.5-v.y*.5);X=uVw.xy+q*uVw.zw;}`;

/** Grão mínimo: tira as faixas dos degradês escuros. */
export const GRAO = `float grao(){return (h1(uint(gl_FragCoord.x),uint(gl_FragCoord.y))-.5)/200.;}
`;

/**
 * Partículas: contas em px de prancheta divididos por `uG`, o degrau de
 * zoom. De perto ou de longe, gota e cristal ficam do mesmo tamanho na
 * tela, e cada um cai num ponto fixo do chão, que se repete a cada `uTi`.
 * `uC` é o meio do mapa: tudo cai na direção dele, e arrastar a mesa não gira
 * a chuva. `recuo` encurta a queda bem longe dali, onde os riscos ficam quase
 * paralelos e pareceriam cair de lado.
 */
export const PARTICULA = `uniform float uT,uF,uZ,uL,uG;uniform vec2 uC,uTi;
vec2 noChao(vec2 h){vec2 o=uVw.xy/uG-30.;return o+mod(h*uTi-o,uTi);}
bool longe(vec2 p,float m){vec2 a=uVw.xy/uG-m,b=(uVw.xy+uVw.zw)/uG+m;return p.x<a.x||p.y<a.y||p.x>b.x||p.y>b.y;}
float ab(vec2 p){return 1.-mapa(p*uG).r;}
void poe(vec2 p){vec2 v=(p*uG-uVw.xy)/uVw.zw;gl_Position=vec4(v.x*2.-1.,1.-v.y*2.,0.,1.);}
const vec2 FORA=vec2(1e6);
float recuo(float d){return mix(1.,.26,smoothstep(440.,1150.,d));}
`;

/** No fragmento: o quanto este pixel está a céu aberto. Risco nenhum invade sala coberta. */
export const CEU_ABERTO = `uniform float uZ,uG;uniform float uH;
vec2 aqui(){return uVw.xy+vec2(gl_FragCoord.x,uH-gl_FragCoord.y)/(uZ/uG);}
float ceu0(){return 1.-mapa(aqui()).r;}
`;
