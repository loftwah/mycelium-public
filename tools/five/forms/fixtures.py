import pymupdf as fitz
for count,filename in [(2,'running-order'),(100,'hundred')]:
 doc=fitz.open()
 for i in range(count):
  p=doc.new_page(width=420,height=595)
  ink=(.10,.11,.13)
  orange=(1,.32,.09)
  p.draw_rect((0,0,420,595),fill=(.94,.95,.96),color=None)
  p.draw_rect((26,26,44,44),fill=orange,color=None)
  p.insert_text((52,40),'VENUE   /   PAPERWORK                      REHEARSAL',fontname='cobo',fontsize=11,color=ink)
  p.insert_text((24,136),('Soundcheck' if i==0 else 'Doors open') if count==2 else 'Checklist',fontname='hebo',fontsize=46,color=ink)
  p.insert_text((26,174),f'PAGE {i+1:03}   /   {count:03}',fontname='cobo',fontsize=14,color=ink)
  for j,item in enumerate((['Line check','Monitor mix','Lighting cues','Run the finale'] if i==0 else ['Guest list','Front desk','Doors','House lights']) if count==2 else ['Arrival','Equipment','Stage','Sign-off']):
   y=235+60*j
   p.draw_line((26,y-24),(394,y-24),color=ink,width=.7)
   p.draw_rect((28,y-9,41,y+4),color=ink,width=1)
   p.insert_text((53,y+3),item,fontsize=17,fontname='hebo',color=ink)
  p.insert_text((26,548),'FICTIONAL EXAMPLE     /     IN-HOUSE COPY',fontname='cobo',fontsize=12,color=ink)
 doc.save(filename+'.pdf',deflate=True,garbage=4)
