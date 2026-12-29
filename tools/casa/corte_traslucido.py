"""El corte del borde del traslúcido sobre la rejilla (public/casa/detalles/traslucido.svg), a escala, con las medidas del
modelo (variante `tragaluz-bajo` de plano.json, a z = 1,6). Si cambian allá, cambiarlas acá: python3 tools/casa/corte_traslucido.py
"""
E=8.0; X0,Y1=6.72,4.22; OX,OY=430,120   # px por cm; el punto de arriba a la izquierda del dibujo, en metros
X=lambda x: OX+(x-X0)*100*E
Y=lambda y: OY+(Y1-y)*100*E
PISO=3.66; o=[]; PESO=' font-weight="600"'
f=lambda v:f'{v:.1f}'
def poli(ps,fill,st='#222',w=1.6,extra=''): o.append(f'<polygon points="{" ".join(f(X(a))+","+f(Y(b)) for a,b in ps)}" fill="{fill}" stroke="{st}" stroke-width="{w}" {extra}/>')
def rect(x0,y0,x1,y1,fill,**k): poli([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],fill,**k)
def linea(ps,st='#222',w=1.6,extra=''): o.append(f'<polyline points="{" ".join(f(X(a))+","+f(Y(b)) for a,b in ps)}" fill="none" stroke="{st}" stroke-width="{w}" {extra}/>')
def txt(px,py,t,sz=17,anc='start',col='#222',b=False): o.append(f'<text x="{f(px)}" y="{f(py)}" font-size="{sz}" text-anchor="{anc}" fill="{col}"{PESO*b}>{t}</text>')
def nota(n,x,y,px,py,t,anc='start'): # línea finita del punto al texto
    o.append(f'<circle cx="{f(X(x))}" cy="{f(Y(y))}" r="3.5" fill="#c0392b"/><line x1="{f(X(x))}" y1="{f(Y(y))}" x2="{f(px)}" y2="{f(py)}" stroke="#c0392b" stroke-width="1"/>')
    s=14 if anc=='start' else -14; o.append(f'<circle cx="{f(px+s)}" cy="{f(py)}" r="12" fill="#c0392b"/>'); txt(px+s,py+5.5,str(n),15,'middle','#fff',True)
    for k,l in enumerate(t): txt(px+s*2.2,py+6+k*20,l,16,anc,b=(k==0))
def cota_h(x0,x1,y,t,dy=-8):
    a,b,c=X(x0),X(x1),Y(y); o.append(f'<path d="M{f(a)} {f(c-7)}V{f(c+7)}M{f(b)} {f(c-7)}V{f(c+7)}M{f(a)} {f(c)}H{f(b)}" stroke="#1f5fa8" stroke-width="1.4" fill="none"/>'); txt((a+b)/2,c+dy,t,16,'middle','#1f5fa8',True)
def cota_v(x,y0,y1,t,dx=8,anc='start'):
    a,b,c=Y(y0),Y(y1),X(x); o.append(f'<path d="M{f(c-7)} {f(a)}H{f(c+7)}M{f(c-7)} {f(b)}H{f(c+7)}M{f(c)} {f(a)}V{f(b)}" stroke="#1f5fa8" stroke-width="1.4" fill="none"/>'); txt(c+dx,(a+b)/2+6,t,16,anc,'#1f5fa8',True)
top=lambda x: 3.949-(x-7.4)*.1415   # cara de arriba del traslúcido
# losa, contrapiso, baldosas; a la izquierda del murete queda la galería (adentro)
rect(7.265,3.30,7.415,3.89,'url(#ladr)')
rect(7.265,3.34,7.92,3.50,'url(#horm)')
poli([(7.415,3.50),(7.92,3.50),(7.92,3.635),(7.665,3.635),(7.665,3.565),(7.415,3.565)],'#d9cfbd')
poli([(7.665,3.635),(7.92,3.639),(7.92,PISO+.004),(7.665,PISO)],'#b5492b') # los primeros 40 cm, con caída hacia la rejilla (1,5 %)
linea([(7.90,PISO+.03),(7.77,PISO+.024)],'#1e88e5',3,'marker-end="url(#fl)"')
# membrana: de abajo del contrapiso, bajo la canal, y sube por el murete
linea([(7.92,3.507),(7.423,3.507),(7.423,3.85)],'#d4007a',4)
# canal y rejilla
linea([(7.43,3.655),(7.43,3.575),(7.66,3.575),(7.66,3.655)],'#4b5563',4)
for k in range(12): rect(7.433+k*.019,3.645,7.445+k*.019,PISO,'#4b5563',w=.6)
# babeta sobre la membrana
linea([(7.418,3.872),(7.432,3.862),(7.432,3.69)],'#6b7280',3)
# viga de madera y traslúcido con su goterón
poli([(6.74,top(6.74)-.03),(7.39,top(7.39)-.03),(7.39,top(7.39)-.18),(6.74,top(6.74)-.18)],'url(#mad)')
poli([(6.74,top(6.74)),(7.55,top(7.55)),(7.55,top(7.55)-.026),(6.74,top(6.74)-.026)],'#bfe3f5','#2a6f97')
linea([(7.50,top(7.5)+.005),(7.559,top(7.559)+.005),(7.559,3.862),(7.568,3.858)],'#222',4)
# baranda
rect(7.70,PISO+.0,7.74,4.19,'#2c2c30'); linea([(7.66,4.19),(7.70,4.205),(7.74,4.175),(7.78,4.19)],'#222',1.4)
rect(7.69,PISO-.012,7.75,PISO,'#2c2c30')
# agua
linea([(6.85,top(6.85)+.018),(7.565,top(7.565)+.018),(7.572,3.85),(7.572,3.68)],'#1e88e5',3,'stroke-dasharray="10 6" marker-end="url(#fl)"')
linea([(7.572,3.63),(7.545,3.592)],'#1e88e5',3,'marker-end="url(#fl)"')
# notas
nota(1,6.95,top(6.95)-.013,398,120,['Traslúcido','vidrio laminado o policarbonato','compacto, fijo · pendiente 14 %'],'end')
nota(2,7.02,top(7.02)-.1,398,250,['Viga de madera 7,5 × 15','una por junta de placa (~1,08 m)','a calcular'],'end')
nota(3,7.31,3.76,398,400,['Murete de 15 cm','apoyo del traslúcido'],'end')
nota(4,7.423,3.545,398,590,['Membrana, entera','pasa por debajo de la canal y','sube 20 cm o más por el murete'],'end')
nota(5,7.33,3.42,398,740,['Losa y viga existentes','espesor a verificar en obra'],'end')
nota(6,7.559,3.885,1420,150,['Goterón, perfil de aluminio','baja 5 cm: el agua se despega','y no vuelve por debajo'])
nota(7,7.72,4.08,1420,265,['Baranda, 1,05 m','del otro lado de la rejilla:','el agua no la toca'])
nota(8,7.432,3.79,1420,385,['Babeta de chapa','tapa el borde de la membrana'])
nota(9,7.64,PISO,1420,490,['Rejilla desmontable, 24 cm','pegada al murete, sin baldosas','en el medio'])
nota(10,7.655,3.59,1420,615,['Canal de 7 cm de hondo','cae hacia la rejilla de unión','y de ahí a la canaleta del patio'])
nota(11,7.88,3.545,1420,740,['Baldosa: 40 cm hacia la rejilla','esa franja cae 1,5 % hacia la','rejilla y devuelve lo que salpica;','el resto cae hacia el patio'])
# cotas
cota_h(7.415,7.559,3.99,'14,4',-10); cota_h(7.415,7.665,3.27,'25',24); cota_h(7.265,7.415,3.27,'15',24); cota_h(7.665,7.72,3.27,'5,5',24)
cota_v(7.62,PISO,3.862,'20',9); cota_v(7.83,3.575,PISO,'8,5',-9,'end')
txt(X(7.0),Y(3.53),'adentro: la galería',18,'middle','#777'); txt(X(7.0),Y(3.53)+24,'(plantas, bajo el traslúcido)',15,'middle','#777')
txt(X(7.86),Y(4.02),'terraza de',18,'middle','#777'); txt(X(7.86),Y(4.02)+22,'la cocina',18,'middle','#777')
# esquema en planta, 1 m = 62 px
px,py,k=560,985,62
U=lambda x,z:(px+(z)*k*1.55,py+(9.1-x)*k)
def pl(ps,fill,st='#222',w=1.4,ex=''): o.append(f'<polygon points="{" ".join(f(U(*p)[0])+","+f(U(*p)[1]) for p in ps)}" fill="{fill}" stroke="{st}" stroke-width="{w}" {ex}/>')
def fle(ps): o.append(f'<polyline points="{" ".join(f(U(*p)[0])+","+f(U(*p)[1]) for p in ps)}" fill="none" stroke="#1e88e5" stroke-width="3" marker-end="url(#fl)"/>')
txt(60,940,'EN PLANTA',20,b=True); 
for n,l in enumerate(['El agua baja por el traslúcido, cae en la','rejilla recta (A), sigue por la de unión (B)','y sale a la canaleta verde del patio (C).','La (B) trae también el agua del techo.']): txt(60,972+n*24,l,17)
pl([(5.6,0),(7.4,0),(7.4,3.25),(5.6,3.25)],'#d6edf8','#2a6f97'); pl([(7.42,0),(9.1,0),(9.1,4.75),(8.68,4.75),(7.42,3.49)],'#e9c4b4')
pl([(7.42,.05),(7.66,.05),(7.66,3.95),(7.42,3.77)],'#4b5563'); pl([(7.0,3.43),(7.1,3.33),(8.62,4.78),(8.52,4.88)],'#4b5563'); pl([(9.1,4.8),(9.1,4.98),(8.6,4.98),(7.4,6.18),(7.4,5.92),(8.52,4.8)],'#9cc79c')
for z in(.6,1.6,2.6): fle([(5.9,z),(7.3,z)])
fle([(7.54,.5),(7.54,3.2)]); fle([(7.9,4.15),(8.35,4.6)])
o.append(f'<line x1="{f(U(5.5,2.1)[0])}" y1="{f(U(5.5,2.1)[1])}" x2="{f(U(9.2,2.1)[0])}" y2="{f(U(9.2,2.1)[1])}" stroke="#c0392b" stroke-width="1.5" stroke-dasharray="14 5 3 5"/>')
a=U(9.2,2.1); txt(a[0]+8,a[1]+2,'corte',16,col='#c0392b')
for t,p in(('A',(7.42,3.05)),('B',(8.05,3.95)),('C',(7.75,5.95))):
    a=U(*p); o.append(f'<circle cx="{f(a[0])}" cy="{f(a[1])}" r="13" fill="#fff" stroke="#222"/>'); txt(a[0],a[1]+6,t,16,'middle',b=True)
a=U(6.4,.12); txt(a[0],a[1],'traslúcido',16,col='#2a6f97'); a=U(8.75,.3); txt(a[0],a[1],'terraza de la cocina',16,col='#7a3a22')
txt(1250,940,'PARA REVISAR EN OBRA',20,b=True)
for n,l in enumerate(['· Medidas en cm, del modelo: medir antes de encargar nada.','· La altura del murete sobre el piso va de 20 a 26 cm: el piso tiene caída.','· Que haya 7 a 8 cm de contrapiso donde va la canal.','· El encuentro de arriba, contra la pared de la ventana del estar.','· Vigas, losa y anclaje de la baranda: los calcula el ingeniero.']): txt(1250,972+n*24,l,16)
open('public/casa/detalles/traslucido.svg','w').write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1230" font-family="Helvetica, Arial, sans-serif">
<defs><marker id="fl" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1e88e5"/></marker>
<pattern id="horm" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#dcdcda"/><path d="M4 6l5 -1l-2 5zM17 16l5 2l-5 3z" fill="#aaa"/><circle cx="19" cy="6" r="1.3" fill="#999"/><circle cx="7" cy="20" r="1.3" fill="#999"/></pattern>
<pattern id="ladr" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#f0e3dc"/><path d="M0 0V16" stroke="#b07a66" stroke-width="2"/></pattern>
<pattern id="mad" width="200" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><rect width="200" height="14" fill="#cfa679"/><path d="M0 5H200M0 11H200" stroke="#a97c4c" stroke-width="1"/></pattern></defs>
<rect width="1800" height="1230" fill="#fff"/>
<text x="60" y="58" font-size="28" font-weight="600" fill="#222">Borde del traslúcido sobre la rejilla · corte</text><text x="1740" y="58" font-size="17" text-anchor="end" fill="#555">anteproyecto · medidas en cm · 2026-12-29</text>
{chr(10).join(o)}
</svg>''')
