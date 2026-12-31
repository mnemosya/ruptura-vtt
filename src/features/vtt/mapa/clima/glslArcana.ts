import { CEU_ABERTO, GRAO, PARTICULA } from "./glsl";

/** Corpo da nuvem, dobrada sobre si e com fios claros nas dobras. Rola no lugar: o ruído gira por dentro. Meia resolução. */
export const NUVEM = `in vec2 q;in vec2 X;out vec4 o;uniform float uF,uV,uGi,uA,uPl;uniform vec2 uVt;uniform vec4 uLz;
float gf(vec2 p,mat2 m){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(m*g2(i),f),dot(m*g2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(m*g2(i+vec2(0,1)),f-vec2(0,1)),dot(m*g2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
float ff(vec2 p,int n){float a=.5,s=0.,w=uGi;for(int i=0;i<n;i++){float c=cos(w),d=sin(w);s+=a*gf(p,mat2(c,d,-d,c));p=M*p+3.1;a*=.5;w=w*1.28+1.7;}return s;}
void main(){vec2 P=X/900.,s=P*1.75,a=uVt*uV;vec2 k=vec2(ff(s*1.15-a*.75,4),ff(s*1.15+vec2(5.2,1.3)-a*.6,4));
 vec2 r=vec2(ff(s*1.5+2.6*k+vec2(1.7,9.2)-a*1.05,4),ff(s*1.5+2.6*k+vec2(8.3,2.8)-a*.95,4));
 float n=ff(s*1.3+2.3*r-a*.9,5),lo=mix(.00,-.40,uF)+uPl,lg=mix(.44,.60,uF),d=smoothstep(lo,lo+lg,n+.35*r.x),fio=1.-abs(ff(s*2.0+2.5*r-a*1.2,3))*3.6;fio=pow(clamp(fio,0.,1.),2.2)*smoothstep(.10,.85,d);
 float t=clamp(.5+1.5*k.x+.8*r.y,0.,1.);
 vec3 c=mix(vec3(.11,.08,.30),vec3(.36,.25,.74),smoothstep(.15,1.,d));c=mix(c,vec3(.16,.50,.68),smoothstep(.56,.95,t)*.75);c=mix(c,vec3(.66,.30,.66),smoothstep(.42,.05,t)*.60);
 vec3 lu=mix(vec3(.72,.70,1.),mix(vec3(.55,.95,1.),vec3(1.,.72,.92),smoothstep(.35,.65,t)),.6);c=mix(c,lu,fio*.52);
 float al=d*mix(.38,.56,uF)*mix(.74,1.,fio)*uA;
 vec2 e=P-uLz.xy;float g=uLz.z*exp(-dot(e,e)/(uLz.w*uLz.w)),br=1.-exp(-g*(.30+1.9*d+1.3*fio));c=mix(c,mix(vec3(.44,.46,1.),vec3(.80,.86,1.),br*br),br*.86);al=min(1.,al+g*(.04+.26*d)*max(uA,.6));
 o=vec4(min(c,vec3(1.))*al,al);}`;

/**
 * Junta visto do alto: tom do chão, sombra da nuvem e a nuvem. `uV` é o que
 * alguém enxerga no nevoeiro: fora dali a nuvem fecha (`uFe` 1), dentro ela
 * abre um pouco (`uVa`). Sala coberta não tem nevoeiro: além do alcance ela só escurece.
 */
export const JUNTA = `in vec2 q;in vec2 X;out vec4 o;${GRAO}uniform sampler2D uN,uVi;uniform vec4 uCor;uniform vec3 uSo;uniform float uOn,uFe,uVa;
vec4 tx(vec2 p){return textureLod(uN,vec2(p.x,1.-p.y),0.);}
void main(){float cb=mapa(X).r,m=(1.-cb)*uOn;vec2 pc=(X-uCx.xy)/uCx.zw;if(pc.x<0.||pc.y<0.||pc.x>1.||pc.y>1.||m<.004&&uFe<.004)discard;float vi=textureLod(uVi,pc,0.).r;vec4 c=vec4(uCor.rgb*uCor.a,uCor.a);
 vec2 p=q-uSo.xy/uVw.zw,e=4./uVw.zw;float s=(tx(p).a*2.+tx(p+e).a+tx(p-e).a+tx(p+vec2(e.x,-e.y)).a+tx(p+vec2(-e.x,e.y)).a)/6.;s=min(.72,s*uSo.z);c=vec4(vec3(.010,.008,.030)*s,s)+c*(1.-s);
 vec4 n=tx(q);float w=clamp(vi+(.55-n.a)*1.5*vi*(1.-vi),0.,1.),fe=uFe*(1.-smoothstep(.12,.80,w));vec3 nc=n.rgb/max(n.a,.02);nc=mix(vec3(dot(nc,vec3(.30,.50,.20))),nc,.74);float pt=uFe*smoothstep(.5,1.,w);c*=mix(1.,mix(.15,1.,uVa),pt);n*=mix(1.,uVa,pt);c=n+c*(1.-n.a);c=mix(c,vec4(mix(vec3(.052,.050,.115),nc*.62,smoothstep(.0,.62,n.a)*.82),1.),fe);
 c+=grao()*c.a;o=c*m+vec4(.004,.010,.018,1.)*cb*uOn*uFe*(1.-smoothstep(.12,.80,vi));}`;

/**
 * Neve arcana. Cada partícula tem um lugar no chão e cai até ele: encolhe
 * durante a queda toda, foge do meio do mapa e o vento a leva em curva.
 * Tamanho em cauda longa: muito pó, várias lascas, poucos cristais grandes.
 */
const NEVE = `${PARTICULA}uniform vec2 uW;float fr,fq,T,s1,s2,s3,pe,R,gr,sp,wa,a0,nf,hq,vis;vec2 L,g;bool la;
void parte(){uint id=uint(gl_InstanceID);float u=h1(id,21u);R=min(1.25*pow(1.-u*.985,-.54),7.6);la=u>.42;pe=clamp((R-1.7)/5.,0.,1.);T=mix(4.8,8.0,h1(id,3u))*mix(1.10,.80,pe);float s0=h1(id,5u),x=uT/T+s0;uint c=uint(floor(x));fr=fract(x);fq=mix(.69,.50,uF);
 L=noChao(vec2(h1(id,c*7u+11u),h1(id,c*7u+12u)));s1=h1(id,c*7u+13u);s2=h1(id,c*7u+14u);s3=h1(id,c*7u+15u);hq=.46+1.0*gn(L/vec2(380.,270.)+uT*.0015)+(h1(id,c*7u+16u)-.5)*.42;
 float nb=(floor(x)-s0)*T,ep=nb*.05,ei=floor(ep),de=.62+1.5*mix(gn(L/vec2(300.,230.)+ei*vec2(17.3,9.1)),gn(L/vec2(300.,230.)+(ei+1.)*vec2(17.3,9.1)),smoothstep(0.,1.,ep-ei));vis=step(h1(id,c*7u+17u),mix(1.,clamp(de,.12,1.),.85));
 g=vec2(clamp(gn(L/520.+nb*vec2(.021,-.013)),-.5,.5)*.7,(1.+.9*clamp(gn(L/430.+nb*vec2(-.05,.04)+7.7),-.5,.5))*mix(1.12,.78,pe));
 gr=(s2-.5)*1.1;sp=mix(.25,.80,s2)*mix(1.,.6,pe)*(s3>.5?1.:-1.);wa=(s1-.5)*.4;a0=s3*6.2832;nf=fq*T*mix(.14,.10,pe)*mix(.8,1.25,s3);}
vec2 de0(){float a=g.x,c=cos(a),s=sin(a);return normalize(uC-L+vec2(.01,.02))*(8.+min(length(L-uC)*.27,108.)*recuo(length(L-uC)))*mix(.8,1.2,s1)+mat2(c,s,-s,c)*uW*g.y;}
vec2 dq(){return normalize(de0());}
vec2 cai(float f){float h=1.-f;vec2 d=dq();return L-de0()*h*(.60+.40*h)+vec2(d.y,-d.x)*(8.5*(1.-exp(-length(uW)/110.))+.008*length(uW))*smoothstep(12.,80.,length(de0()))*mix(1.2,.55,pe)*mix(.6,1.3,s2)*smoothstep(0.,.42,h)*sin(6.2832*(mix(.95,1.45,s1)*mix(1.,.70,uF)*h+s3));}
vec2 ponta(float an,vec2 d){vec2 u=vec2(cos(an),sin(an)),z=vec2(cos(a0),sin(a0));return normalize(u*(dot(z,d)<0.?-1.:1.)*.5+d*(.40+.35*uF));}
vec3 cor(float h){h=clamp(h,0.,1.)*3.;return h<1.?mix(vec3(.98,.50,.90),vec3(.68,.50,1.),h):h<2.?mix(vec3(.68,.50,1.),vec3(.50,.62,1.),h-1.):mix(vec3(.50,.62,1.),vec3(.42,.92,1.),h-2.);}
vec4 forma(){return vec4(mix(.20,.66,s1*s1*.6+s2*.4),mix(.62,1.38,s3),s2>.66?mix(.52,.80,s1):2.,h1(uint(gl_InstanceID),33u));}
`;

/** Losango torto: proporção, ponta de cima, corte e faceta variam. x máscara, y luz da faceta, z faísca. */
const LASCA = `vec3 lasca(vec2 p,vec2 ax,float R,vec4 fo,float gi,float af){float y=dot(p,ax),x=dot(p,vec2(ax.y,-ax.x)),cg=cos(gi),W=max(R*fo.x*(.14+.86*abs(cg)),.34),ry=y>0.?R*fo.y:R*(2.-fo.y),d=(abs(x)/W+abs(y)/ry-1.)*W*ry/length(vec2(W,ry));d=max(d,abs(y)-ry*fo.z);
 float lx=x*(cg<0.?-1.:1.)+y*(fo.w-.5)*.22,s=smoothstep(-.30-af,.30+af,lx),l=mix(.26+.44*abs(cos(gi+1.05)),.50+.50*abs(cos(gi-.30)),s);l*=mix(1.,.76,smoothstep(-af,af,(fo.w>.5?y:-y)-ry*.18));l+=.22*exp(-lx*lx/.30)*smoothstep(3.,5.5,R);
 float bo=smoothstep(-.95-af,-.15,d)*smoothstep(2.2,4.2,R);l=l*mix(1.,.82,smoothstep(2.2,4.2,R))+bo*.42*s;return vec3(smoothstep(af,-af,d)*mix(1.,.42+.58*max(bo,l*l),smoothstep(2.2,4.2,R)),l,pow(abs(cos(gi-1.15)),26.));}
`;

export const CRISTAL = [
  `${NEVE}out vec2 q;flat out float al,w,co,bl,es,gi,vl;flat out vec2 ax;flat out vec4 fo;flat out vec3 cr,c2;void main(){parte();if(longe(L,170.+length(uW)*2.)){poe(FORA);return;}float f=fr/fq,h=1.-f,tf=fq*T;vec2 a=cai(min(f,1.)),b=cai(max(f-mix(.13,.20,uF),0.)),v=a-b;co=length(v)*.5;vec2 d=normalize(v+dq()*.3);
 float cr0=mix(.50,.42,pe)+h*(1.18-.18*h)*mix(3.20,2.13,pe);es=la?R*cr0*(1.+.16*uF*uF):0.;w=la?max(.5,R*.26)*cr0:mix(.40,.95,s1)*cr0;bl=.34+h*h*h*(.7+.34*R)*mix(.7,1.3,s2);vl=smoothstep(.3,1.6,co)*mix(.75,1.,uF);fo=forma();cr=cor(hq);c2=cor(hq+(fo.w-.5)*.9);
 gi=gr+h*tf*sp+.6*smoothstep(0.,.34,h)*sin(6.2832*nf*h);float an=a0+h*tf*wa;vec2 u=ponta(an,d),pp=vec2(d.y,-d.x);ax=vec2(dot(u,pp),dot(u,d));
 vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float g0=max(es*2.+bl,w*2.6+bl)+2.;q=vec2(e.x*g0,e.y*(co+g0));vec2 p=(a+b)*.5+pp*q.x+d*q.y;
 al=f<1.?vis*smoothstep(0.,.09,f)*mix(1.,mix(.72,.50,pe),h)*mix(.68,1.,s3)*uL*ab(L):0.;poe(al<.01?FORA:p);}`,
  `${LASCA}in vec2 q;flat in float al,w,co,bl,es,gi,vl;flat in vec2 ax;flat in vec4 fo;flat in vec3 cr,c2;out vec4 o;${CEU_ABERTO}void main(){float af=.45/uZ,tr=smoothstep(-co-w,co,q.y),ta=smoothstep(w*mix(.15,.9,tr)+af,0.,abs(q.x))*tr*tr*smoothstep(co+1.,co-1.,q.y)*vl;vec2 pc=q-vec2(0.,co);float cb=dot(pc,pc),m,ha;vec3 c;
 if(es>0.){vec3 k=lasca(pc,ax,es,fo,gi,bl*.5+af);ta*=.42;m=max(k.x,ta);c=k.x>ta?mix(cr,c2,smoothstep(-es,es,dot(pc,ax)))*k.y*1.28+k.z*.22+.12:cr;ha=exp(-cb/(es*es*.55+2.))*(.12+.12*k.z);}
 else{float l=length(vec2(q.x,max(abs(q.y)-co,0.)));m=smoothstep(w+bl*.7+af,min(w-bl*.8-af,w*.2),mix(l,sqrt(cb),vl));m=max(m,ta*.8);c=mix(cr,vec3(1.),.30);ha=exp(-cb/(w*w*4.+1.))*.30;}
 o=vec4((min(c,vec3(1.))*m+cr*ha)*al,(m*(es>0.?.52:.74)+ha*.1)*al)*ceu0();}`,
] as const;

/** No chão: antes de a grande chegar, uma luz se fecha embaixo dela; ao tocar, assenta e apaga. */
export const CRISTAL_NO_CHAO = [
  `${NEVE}out vec2 q;flat out float k,ta,al,w,es,gi,pg,gg;flat out vec2 ax;flat out vec4 fo;flat out vec3 cr,c2;void main(){parte();if(longe(L,20.)){poe(FORA);return;}k=(fr-fq)/(1.-fq);ta=max(0.,(fr-fq)*T);pg=pe;gg=s2*6.2832;float cz=mix(.50,.42,pe)*(1.-.50*clamp(k,0.,1.));es=la?R*cz*(1.+.16*uF*uF):0.;w=(la?max(.5,R*.26):mix(.40,.95,s1))*cz;fo=forma();cr=cor(hq);c2=cor(hq+(fo.w-.5)*.9);
 gi=gr-sp*exp(-3.6*ta)*sin(5.5*ta)/5.5;float an=a0-wa*(1.-exp(-8.*ta))/8.;ax=ponta(an,dq());
 float me=k<0.?(la&&pe>.18?17.:0.):max(es*2.+3.,pe>.4&&ta<.9?17.:6.);vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=e*me;al=me>0.&&k<1.?vis*mix(.55,1.,s3)*uL*ab(L)*(k<0.?1.:1.-smoothstep(mix(.25,.62,s1),1.,k)):0.;if(k<0.)k=fr/fq-2.;poe(al<.01?FORA:L+q);}`,
  `${LASCA}in vec2 q;flat in float k,ta,al,w,es,gi,pg,gg;flat in vec2 ax;flat in vec4 fo;flat in vec3 cr,c2;out vec4 o;${CEU_ABERTO}void main(){float af=.45/uZ,cb=dot(q,q),m=0.,ha=0.;vec3 c=cr;
 if(k<0.){float f=k+2.,r=mix(12.,3.5,f);ha=exp(-cb/(r*r*.5))*f*f*f*.26*pg*smoothstep(17.,12.,sqrt(cb));}
 else{float to=exp(-3.*ta);if(es>0.){vec3 l=lasca(q,ax,es,fo,gi,af);m=l.x*mix(.62,1.,to);c=mix(cr,c2,smoothstep(-es,es,dot(q,ax)))*l.y*1.22+l.z*.18*to+.10;ha=exp(-cb/(es*es*.55+2.))*(.05+.10*to);
   if(pg>.4&&ta<.9)for(int i=0;i<3;i++){float a=gg+float(i)*2.2+.5*sin(gg*3.+float(i)),S=mix(6.,14.,fract(gg*1.7+float(i)*.37))*(1.-exp(-4.5*ta));m=max(m,smoothstep(.62+af,.62-af,length(q-S*vec2(cos(a),sin(a))))*(1.-smoothstep(.15,.9,ta))*.9);}}
  else{m=smoothstep(w+.3+af,w*.3,sqrt(cb))*mix(.55,.95,to);c=mix(cr,vec3(1.),.25);ha=exp(-cb/(w*w*4.+1.))*.18;}}
 o=vec4((min(c,vec3(1.))*m+cr*ha)*al,(m*(es>0.?.52:.74)+ha*.1)*al)*ceu0();}`,
] as const;
