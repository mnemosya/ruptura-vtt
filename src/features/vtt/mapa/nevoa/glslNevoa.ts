/**
 * Fumaça e névoa desenhadas: rolos de tons chapados, com a luz no alto à
 * esquerda. Contas em pixels da tela a partir do canto de cima; `uCen` e `uR`
 * põem o rolo no lugar.
 */

export const CABECA_NEVOA = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.+2.*fract(sin(p)*43758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f);return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
`;
export const TUDO = `void main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}`;

/** Rolos por fumaça, bolhas por rolo e vãos (quem está dentro) que cabem no sombreador. */
export const MAX_ROLOS = 34, BOLHAS = 7, MAX_VAOS = 4;

/**
 * Os rolos. `uMx` diz onde a máscara cai na tela, `uB` quanto a sombra se
 * desfaz no chão e `uBur`/`uRas` são os vãos: onde a pessoa está e o rastro
 * que a fumaça ainda não fechou.
 */
const rolos = (nevoa: boolean) => `uniform vec4 uC[${MAX_ROLOS * BOLHAS}];uniform vec4 uL[${MAX_ROLOS}];uniform int uN,uNv;uniform vec2 uTam,uCen;uniform float uR,uT,uK,uB,uOp,uMw;uniform vec3 uBur[${MAX_VAOS}];uniform vec2 uRas[${MAX_VAOS}];uniform vec4 uCor[4],uMx;uniform sampler2D uM;out vec4 o;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float corpoDe(vec2 p,int l){float d=9.;for(int i=0;i<7;i++){vec4 c=uC[l*7+i];if(c.z>0.)d=smin(d,length(p-c.xy)-c.z,.012);}return d;}
float luzDe(vec2 p,int l){float d=9.;for(int i=0;i<7;i++){vec4 c=uC[l*7+i];if(c.z>0.&&c.w>.05)d=smin(d,length(p-c.xy-vec2(-.60,-.80)*c.z*(1.-c.w)*.80)-c.z*c.w-step(.99,c.w)*2.5/uR,.010);}return d;}
float dobraDe(vec2 p,int l,float t){if(t<.27)return 9.;float d=9.;for(int i=1;i<3;i++){vec4 c=uC[l*7+i];if(c.z<.10||c.w<.55)continue;vec2 v=normalize(vec2(.75,.66));float k=.17*c.z;d=min(d,max(length(p-c.xy)-c.z*.90,-(length(p-c.xy+v*k)-c.z*.94)));}return d;}
${nevoa ? "uniform float uTom;" : ""}void main(){o=vec4(0.);vec2 px=vec2(gl_FragCoord.x,uTam.y-gl_FragCoord.y),mq=(px-uMx.xy)/uMx.zw;if(mq.x<0.||mq.y<0.||mq.x>1.||mq.y>1.)return;
 float mk=textureLod(uM,mq,0.).r;if(mk<.004)return;${nevoa ? "" : "mk=smoothstep(.5-uMw,.5+uMw,mk);if(mk<=0.)return;"}
 vec2 p0=(px-uCen)/uR,p=p0;float e=1.1/uR,vd=9.;
 bool ha=false;for(int i=0;i<uNv&&!ha;i++)ha=uBur[i].z>.001&&length(p0-uBur[i].xy)<uBur[i].z*3.;for(int l=0;l<uN&&!ha;l++){vec4 q=uL[l];vec2 v=p0-q.xy;float k=q.w*1.12+.22;ha=dot(v,v)<k*k;}if(!ha)return;
 for(int i=0;i<uNv;i++){float vr=uBur[i].z;if(vr<=.001)continue;vec2 v=p0-uBur[i].xy,w=p0-uRas[i];float di=smin(length(v)-vr,length(w)-vr*.72,vr*.7)+vr*.13*gn(p0*2.1+vec2(uT*.09,-uT*.07)),k=exp(-max(di,0.)/(vr*.75));vec2 c=mix(w,v,smoothstep(vr*.9,-vr*.2,length(v)-length(w)));p-=c/max(length(c),1e-3)*min(vr*${nevoa ? ".12" : ".56"}*k,length(c)*.9);vd=min(vd,di/vr);}
 p+=vec2(gn(p*1.7+.4*sin(uT*.13)),gn(p*1.7+7.3-.4*sin(uT*.11)))*.085;
 vec4 c=uCor[1];float a=0.,dg=dot(p,vec2(.60,.80))*uK;
 int ini=0;for(int l=uN-1;l>0;l--){vec4 q=uL[l];vec2 v=p-q.xy;if(dot(v,v)>q.w*q.w${nevoa ? "||dot(v,vec2(.60,.80))>q.w*.02" : ""})continue;if(corpoDe(p,l)<-e*1.5){ini=l;break;}}
 for(int l=ini;l<uN;l++){vec4 q=uL[l];if(length(p-q.xy)>q.w*1.12+.13)continue;float corpo=corpoDe(p,l);if(corpo>.09)continue;float ld=dot(p-q.xy,vec2(.60,.80))/q.w;float s=smoothstep(e,-e,corpo)${nevoa ? "*mix(1.,smoothstep(1.02,.30,ld+.25*gn(p*1.9+q.xy)),uB)" : ""};
  float n=gn(p*2.3+q.xy*5.);float vao=.085*smoothstep(-.16,.30,n)*min(1.,q.w*2.6);
  c=mix(c,uCor[1],smoothstep(e,-e,corpo-vao)*smoothstep(e,4.*e,vao)*a*(1.-s));if(s<=0.)continue;
  vec4 t=mix(uCor[0],uCor[1],smoothstep(e,-e,corpoDe(p+vec2(.60,.80)*q.w*(.20+.22*(1.-q.z)),l)));
  float lz=smoothstep(e,-e,max(luzDe(p,l),-dobraDe(p,l,q.w)));
  vec4 cl=mix(uCor[2],mix(uCor[1],uCor[2],.52),smoothstep(-.35,.85,dg));
  ${nevoa ? "cl.rgb=mix(cl.rgb,mix(uCor[1].rgb,cl.rgb,.42),uTom);" : ""}t=mix(t,cl,lz);
  float fio=(.020+.034*q.w)*smoothstep(-.12,.30,gn(p*1.6+q.xy*4.+2.))*smoothstep(.55,-.35,dg)*step(.15,q.w);
  if(lz>0.&&fio>e){float hi=smoothstep(-e,e,luzDe(p+vec2(-.60,-.80)*fio,l))*smoothstep(e,3.*e,fio);t=mix(t,uCor[3],hi*lz);}
  c=mix(c,t,s);a=max(a,s);}
 ${nevoa ? "if(vd<8.)a*=smoothstep(-.95,-.25,vd);a*=c.a*min(1.,uOp);"
  : "float ab=1.;if(vd<8.){a*=smoothstep(-.16,.30,vd);float z=(vd-.40)/.36;ab=1.+.6*exp(-z*z);}a*=c.a*mix(1.,.80,smoothstep(.55,1.02,length(p))*uB)*min(1.,uOp*ab)*mk;"}o=vec4(c.rgb*a,a);}`;

export const FUMACA = rolos(false);
export const BANCO = rolos(true);

/**
 * Junta os bancos de névoa, o véu entre eles e o que alguém enxerga (`uV`):
 * onde a vista alcança, a névoa afina até `uDen`. `uVw` é o retângulo da tela,
 * `uMx`/`uPx`/`uCx`/`uFx` o da forma, do corte nas paredes, da vista e dos
 * bancos, no mapa.
 */
export const JUNTA_NEVOA = `uniform vec2 uTam;uniform vec4 uVw,uMx,uPx,uCx,uFx;uniform float uT,uOp,uVeu,uDen,uMw;uniform vec3 uCv;uniform sampler2D uM,uV,uF,uP;out vec4 o;
void main(){o=vec4(0.);vec2 p=uVw.xy+vec2(gl_FragCoord.x,uTam.y-gl_FragCoord.y)/uTam*uVw.zw,mt=(p-uMx.xy)/uMx.zw;if(mt.x<0.||mt.y<0.||mt.x>1.||mt.y>1.)return;vec2 mc=(p-uPx.xy)/uPx.zw;float ma=textureLod(uM,mt,0.).r,mk=mc.x<0.||mc.y<0.||mc.x>1.||mc.y>1.?0.:smoothstep(.5-uMw,.5+uMw,textureLod(uP,mc,0.).r);if(ma<.004||mk<=0.)return;
 vec2 q=(p-uFx.xy)/uFx.zw;vec4 f=textureLod(uF,vec2(q.x,1.-q.y),0.);float v=textureLod(uV,(p-uCx.xy)/uCx.zw,0.).r,n=gn(p*.016+vec2(uT*.05,-uT*.04));
 float n2=gn(p*.0075+vec2(-uT*.03,uT*.025)),w=clamp(v+(.20*n2+.10*n)*4.*v*(1.-v),0.,1.),ab=w*w*w*(w*(w*6.-15.)+10.),fu=smoothstep(.02,.50,w)*(1.-uDen);f.rgb=mix(f.rgb,uCv*f.a*1.04,fu*.85);
 float mw=clamp(ma+(.16*n2+.10*n+.10*(f.a-.5))*4.*ma*(1.-ma),0.,1.),ar=smoothstep(.10,.88,mw);
 float a=f.a+uVeu*(1.-f.a);vec3 c=f.rgb+uCv*uVeu*(1.-f.a);float k=min(ar*uOp*mix(1.,uDen,ab),1.)*mk;o=vec4(c*k,a*k);}`;
