import { CEU_ABERTO, GRAO, PARTICULA } from "./glsl";

/** Névoa macia atrás dos fios, só na chuva forte. Meia resolução. */
export const NEVOA_CHUVA = `in vec2 q;in vec2 X;out vec4 o;uniform float uT,uV,uK;uniform vec2 uVt;
void main(){vec2 p=X/900.*2.1-uVt*uV;vec2 w=vec2(fb(p*1.3+uT*.03,4),fb(p*1.3+vec2(5.2,1.3)-uT*.025,4));float n=fb(p*1.1+w*1.5,5);float d=smoothstep(-.22,.42,n);d*=d;
 float a=d*uK;vec3 c=mix(vec3(.34,.46,.55),vec3(.66,.77,.84),d);o=vec4(c*a,a);}`;

/**
 * Poças: água que enche as partes baixas de um relevo que ninguém vê. Sai
 * a distância até a margem (r). Só refaz quando a quantidade ou a cena
 * mudam. `uF` é o nível da água.
 */
export const POCAS = `in vec2 q;in vec2 X;out vec4 o;uniform float uF;uniform vec2 uOr;
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float soltas(vec2 W,float ce,float r0,float r1,float pr,uint se){float m=1e3;vec2 b=floor(W/ce);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 c=b+vec2(i,j);uint a=uint(int(c.x)+4096),e=uint(int(c.y)+4096)+se;float gr=clamp((pr-h1(a,e))/.16,0.,1.);if(gr<=0.)continue;
 vec2 v=W-(c+.5+.34*(vec2(h1(a+3u,e),h1(a+5u,e))*2.-1.))*ce;float R=mix(r0,r1,pow(h1(a+7u,e),1.5))*sqrt(gr),an=h1(a+11u,e)*6.2832;
 float d=sm(length(v)-R,length(v-vec2(cos(an),sin(an))*R*1.15)-R*.66,R*.9);d=sm(d,length(v+vec2(cos(an+.9),sin(an+.9))*R*1.2)-R*.44,R*.8);m=min(m,d);}return m;}
float re1(vec2 X){vec2 a=X+vec2(gn(X/140.+3.3),gn(X/140.+vec2(8.1,2.6)))*58.+vec2(gn(X/61.+1.2),gn(X/61.+6.9))*15.;
 float n=gn(a/vec2(88.,70.)+vec2(5.7,1.3))+.36*gn(a/vec2(42.,37.)+2.9)+.05*gn(a/17.+7.),z=gn(X/260.+vec2(4.2,7.4));return(uF<.58?mix(.243,.338,(.58-uF)/.72)+max(-.14-uF,0.)*.95:mix(.243,.125,(uF-.58)*2.))-.42*z-n;}
float rel(vec2 X){return re1(X)*.28+.18*(re1(X+vec2(9.,3.))+re1(X+vec2(-9.,-3.))+re1(X+vec2(-3.,9.))+re1(X+vec2(3.,-9.)));}
void main(){vec2 W=X-uOr;float e=1.5,h=rel(W),hx=rel(W+vec2(e,0.)),hy=rel(W+vec2(0.,e)),d=h/max(length(vec2(hx-h,hy-h))/e,.0085);
 d=min(d,soltas(W+vec2(gn(W/26.+4.),gn(W/26.+17.))*7.,74.,1.6,5.2,mix(.10,.34,uF),377u));d=max(d,(mapa(X).g-.45)*9.);o=vec4(clamp(d/64.+.5,0.,1.),0.,0.,1.);}`;

/** Quanto falta até a margem de uma poça, em px de prancheta; negativo dentro d'água. */
const AGUA = `uniform sampler2D uP;uniform float uPo;
float agua(vec2 X){if(uPo<.5)return 32.;vec2 p=(X-uCx.xy)/uCx.zw;return(textureLod(uP,vec2(p.x,1.-p.y),0.).r-.5)*64.;}
`;

/** Chão molhado: tom, poças com o céu refletido e a névoa por cima. */
export const CHAO = `in vec2 q;in vec2 X;out vec4 o;${AGUA}${GRAO}uniform sampler2D uN;uniform vec4 uCor;uniform float uOn,uCl,uF,uT;uniform vec2 uOr;
float ceu(vec2 X){vec2 c=X-uOr;return(gn(c/vec2(118.,46.)+vec2(uT*.05,1.7))+.5*gn(c/vec2(24.,18.)-uT*.04))*.5+.5;}
void main(){vec4 ma=mapa(X);float m=(1.-ma.r)*uOn;if(m<.004)discard;vec4 n=texture(uN,vec2(q.x,1.-q.y)),b=vec4(uCor.rgb*uCor.a,uCor.a);
 float d=agua(X);if(d<18.){float ok=smoothstep(.62,.38,ma.g),mo=smoothstep(18.,-2.,d)*ok*.10;b=vec4(vec3(.004,.016,.026)*mo,mo)+b*(1.-mo);float p=smoothstep(1.,-1.4,d)*ok;
  if(p>0.){vec2 Y=X+vec2(gn(X/11.+uT*.8),gn(X/11.+5.-uT*.7))*6.*uF;float s=ceu(Y)-.05*smoothstep(-5.,0.,d);
   float a=p*.52;b=vec4(vec3(.105,.205,.255)*a,a)+b*(1.-a);a=p*(smoothstep(.40,.66,s)*.40+smoothstep(.555,.575,s)*.10);b=vec4(vec3(.36,.52,.60)*a,a)+b*(1.-a);}}
 o=min(n+b*(1.-n.a),vec4(1.));o=mix(o,vec4(.78,.87,.95,1.),uCl);o+=grao()*o.a;o*=m;}`;

/**
 * Cada gota tem peso próprio (muita garoa, algumas médias, poucas pesadas),
 * cai reto fugindo do meio do mapa, chega firme e o chão engole o rastro.
 * As primeiras `uMc.x·uMc.y·4` caem em pontos marcados: um por pedaço de
 * 120 px, de tempos em tempos, sozinhas ou em grupos de 2 a 4. São elas que
 * abrem onda no chão.
 */
const GOTA = `${AGUA}${PARTICULA}uniform vec2 uMc;uniform vec3 uTk[24];uniform int uNt;float fr,fq,T,s1,s2,s3,ps,gp;vec2 L;
void gota(){uint id=uint(gl_InstanceID),nx=uint(uMc.x),nm=nx*uint(uMc.y)*4u;ps=pow(h1(id,21u),mix(4.6,2.0,uF));T=mix(.95,1.30,h1(id,3u));fq=mix(.38,.25,ps)/T;float x=uT/T+h1(id,5u);uint c=uint(floor(x));fr=fract(x);L=noChao(vec2(h1(id,c*7u+11u),h1(id,c*7u+12u)));s1=h1(id,c*7u+13u);s2=h1(id,c*7u+14u);s3=h1(id,c*7u+15u);
 gp=0.;if(id<nm){gp=1.;uint ce=id/4u,j=id%4u,cx=ce%nx,cy=ce/nx;T=mix(1.8,3.2,h1(ce,61u));x=uT/T+h1(ce,62u);c=uint(floor(x))*9u;float qt=h1(ce,c+71u),n=qt<.42?1.:qt<.68?2.:qt<.88?3.:4.,fj=float(j);bool on=h1(ce,c+72u)<mix(.46,.80,uF)&&fj<n;
  vec2 o=(vec2(h1(ce,c+73u),h1(ce,c+74u))-.5)*92.;vec2 P=vec2((float(cx)+.25+.5*float(cy&1u))*120.,(float(cy)+.5)*116.)+o;float a=6.2832*h1(ce,c+75u)+fj*2.1+(s1-.5)*1.5;if(j>0u)P+=vec2(cos(a),sin(a))*mix(13.,34.,s2);L=noChao(P/uTi);
  ps=j==0u?mix(.10,1.,pow(s1,1.15)):mix(.02,.58,pow(s1,1.8));fq=mix(.38,.25,ps)/T;fr=fract(x)-(j==0u?0.:mix(.06,.62,h1(id,c+76u)))/T;if(!on)L=FORA;}}
// em cima de objeto ou de token
bool emPe(vec2 p){vec2 X=p*uG;if(mapa(X).g>.45)return true;for(int i=0;i<uNt;i++)if(distance(X,uTk[i].xy)<uTk[i].z)return true;return false;}
vec2 cai(float h){vec2 r=L-uC;float d=length(r);return L+r/max(d,1.)*(11.+min(d*.36,158.)*recuo(d))*mix(.8,1.2,s1)*h*(.55+.45*h);}
`;

export const FIO = [
  `${GOTA}out vec2 q;flat out float al,w,co;void main(){gota();if(longe(L,240.)){poe(FORA);return;}float h=1.-fr/fq,dl=mix(.22,.52,ps)*mix(.85,1.15,s2);vec2 r=L-uC,a=cai(max(h,0.)),b=cai(clamp(h+dl,0.,1.3)),v=b-a;co=length(v)*.5;vec2 d=normalize(v+r/max(length(r),1.)*.02);
 w=mix(.24,.56,ps)*(1.+.45*max(h,0.));al=h>-dl?smoothstep(1.,.80,h)*mix(mix(.46,.36,uF),.72,ps)*mix(.65,1.,s2)*mix(1.,.60,max(h,0.))*uL:0.;
 vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float g=w+1./uZ;q=vec2(e.x*g,e.y*(co+g));poe(al<.01?FORA:(a+b)*.5+vec2(-d.y,d.x)*q.x+d*q.y);}`,
  `in vec2 q;flat in float al,w,co;out vec4 o;${CEU_ABERTO}void main(){float d=length(vec2(q.x,max(abs(q.y)-co,0.))),k=smoothstep(w+.55/uZ,max(w-.45/uZ,0.),d)*pow(clamp(1.-(q.y+co)/(2.*co+.8),0.,1.),1.45)*al*ceu0();o=vec4(vec3(.80,.90,.97)*k,k*.9);}`,
] as const;

/** Respingo no seco, em objeto e em token: a garoa marca um ponto, a pesada abre gotículas em volta. */
export const RESPINGO = [
  `${GOTA}out vec2 q;flat out float al,t,gg,R,pp;void main(){gota();if(longe(L,12.)){poe(FORA);return;}pp=ps;t=(fr-fq)*T/mix(.15,.30,ps);R=mix(1.6,7.,ps)*mix(.8,1.2,s1);gg=s3*6.2832;al=t>0.&&t<1.?ab(L)*mix(.34,.90,ps)*mix(.6,1.,s2)*uL:0.;if(al>=.01&&agua(L*uG)<=-.5&&!emPe(L))al=0.;
 q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(R*1.2+1.6);poe(al<.01?FORA:L+q);}`,
  `in vec2 q;flat in float al,t,gg,R,pp;out vec4 o;${CEU_ABERTO}void main(){float l=length(q),af=.55/uZ,k=1.-t,c=.48+.42*pp,m=.75*exp(-l*l/(c*c))*(1.-smoothstep(.0,.45,t));
 if(pp>.10){float e=1.-k*k,n=2.+floor(2.9*pp);for(int i=0;i<6;i++){if(float(i)>=n)break;float a=gg+(float(i)+.95*sin(gg*5.+float(i)*2.4))*6.2832/n,b=fract(gg*1.7+float(i)*.618),S=R*mix(.28,1.20,b)*e,r=mix(.24,.52,pp)*(1.25-.6*b)*(1.-.5*t);m=max(m,smoothstep(r+af,max(r-af,0.),length(q-S*vec2(cos(a),sin(a))))*k*k*.80);}
  float w=(l-R*.62*e)/.6;m=max(m,exp(-w*w)*.16*k*k*smoothstep(.12,.45,pp));}
 m*=al*ceu0();o=vec4(vec3(.82,.92,.98)*m,m*.9);}`,
] as const;

/** Onda: a mesma gota, no instante em que chega. Círculo fino que abre e apaga; a margem da poça corta. */
export const ONDA = [
  `${GOTA}out vec2 q;flat out float a,r,k,pp,se;void main(){gota();if(longe(L,24.)){poe(FORA);return;}float w0=agua(L*uG);se=w0>1.5&&gp>.5?1.:0.;pp=ps;float vi=min(mix(.36,1.02,pp),T*(1.-fq)-.02);k=(fr-fq)*T/vi;r=.5+mix(2.4,21.,pow(pp,1.15))*mix(1.,.95,se)*mix(.85,1.12,s2)*(1.-pow(1.-clamp(k,0.,1.),1.9));a=k>0.&&k<1.&&(se>.5||w0<-1.&&(gp>.5||ps>.40||s2>mix(.34,.66,uF)))?pow(1.-k,mix(mix(1.35,1.05,se),.72,pp*pp))*mix(mix(.34,.62,se),.92,pp)*ab(L)*uL:0.;if(a>=.01&&emPe(L))a=0.;
 q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(r+2.);poe(a<.01?FORA:L+q);}`,
  `in vec2 q;flat in float a,r,k,pp,se;out vec4 o;${AGUA}${CEU_ABERTO}void main(){vec2 F=aqui();vec4 ma=mapa(F);float ag=(se>.5?1.:smoothstep(.2,-1.2,agua(F)))*smoothstep(.62,.38,ma.g)*(1.-ma.r);if(ag<=0.)discard;
 float l=length(q),lu=dot(q/max(l,.01),vec2(-.6,-.8)),s=.36+.34*k+.18/uZ,w=(l-r)/s,w2=(l-r*.50)/(s*1.15),m=(exp(-w*w)+.15*exp(-w2*w2)*smoothstep(.25,.50,k)*step(5.,r))*clamp(.50+.32*lu+.55*gn(q/max(r,1.)*1.3+r*.05+pp*9.),.10,1.)*.80+exp(-l*l/(.8+pp))*(1.-smoothstep(0.,.16,k))*.8;m*=a*ag;o=vec4(vec3(.82,.93,.98)*m,m*.9);}`,
] as const;

