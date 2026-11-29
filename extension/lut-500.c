static inline float clamp(float x){return x<0?0:x>1?1:x;}
static inline float sm(float x){x=clamp(x);return x*x*(3-2*x);}
static inline float min(float a,float b){return a<b?a:b;}
static inline float max(float a,float b){return a>b?a:b;}
__attribute__((export_name("apply"))) void apply(unsigned char *p,const float *lut,int n,float strength){
 const int N=33,Q=35937;for(int i=0;i<n;i++,p+=4){if(!p[3])continue;float r=p[0],g=p[1],b=p[2],x=r*(32.f/255),y=g*(32.f/255),z=b*(32.f/255);int X=(int)x,Y=(int)y,Z=(int)z;X=X>31?31:X;Y=Y>31?31:Y;Z=Z>31?31:Z;float fx=x-X,fy=y-Y,fz=z-Z;int o=(Z*N+Y)*N+X;float c=(max(max(r,g),b)-min(min(r,g),b))/255.f,l=(.2126f*r+.7152f*g+.0722f*b)/255.f,mix=strength*(.25f+.75f*max(sm(c/.12f),sm(min(l,1-l)/.10f)));for(int k=0;k<3;k++){const float *v=lut+k*Q+o;float a=v[0]+(v[1]-v[0])*fx,bb=v[N]+(v[N+1]-v[N])*fx,cc=v[N*N]+(v[N*N+1]-v[N*N])*fx,d=v[N*N+N]+(v[N*N+N+1]-v[N*N+N])*fx;float u=a+(bb-a)*fy,t=cc+(d-cc)*fy;float val=clamp(u+(t-u)*fz)*255.f;p[k]=(unsigned char)(p[k]+(val-p[k])*mix+.5f);}}
}
