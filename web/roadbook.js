// Local names live in the content catalogue. Save keys stay tied to the
// approach and world so renaming a shop never orphans a visit or print.
const regions={
  'Mountain pass':['Saddle House','Misty Bend','The Lookout','High Road','Eagle Rock'],
  'Monsoon hills':['B-Side','Kaapi','Cloud Rest','Mile 9','Blue Gap'],
  'Reservoir':['The Landing','Jetty Chai','Boat House','Spillway','Heron Point'],
  'Rain forest':['Understory','Pepper & Tin','Fern Walk','Green Mile','Moss Steps'],
  'Laterite coast':['Salt Air','Palm Shade','Beacon Inn','Harbour Road','Red Bluff'],
  'Dry plateau':['Crosswind','Brass Cup','Moon Yard','Wind Farm','Star Hill'],
  'Hill town':['Balcony','Last Bus','Market Rooms','Depot','Clock Tower']
}
const kinds=['cafe','coffee','lodge','fuel','view']
const people=['Anil','Meera','Joseph','Venu','Maya','Lakshmi','Rafi','Nila','Leela','Saju','Asha','Manu']
const remarks={
  'Mountain pass':'“You can see three bends of the old road below the tea shed. On a clear day you can see the lake.”',
  'Monsoon hills':'“See the red soil on my shoes? I took the short way down through the tea.”',
  'Reservoir':'“The last boat leaves a line of gold across the water. Give it a minute.”',
  'Rain forest':'“If you switch the engine off you can hear where the water drops.”',
  'Laterite coast':'“The light sweeps round so slowly you can take two shots between flashes.”',
  'Dry plateau':'“Let your eyes adjust after sundown. It’s worth staying up.”',
  'Hill town':'“The bus driver knows everyone on this street. Some mornings it takes him half an hour.”'
}
export function identity(place){
  const i=kinds.indexOf(place.kind),names=regions[place.region]||regions['Monsoon hills']
  const intro=place.region==='Monsoon hills'&&Math.abs(place.x)<350&&Math.abs(place.z)<460
  let hash=17
  for(const char of String(place.id))hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0
  const h=intro?i:hash%people.length
  return {title:names[i],host:people[h],actor:intro?i%4:h%4,remark:remarks[place.region]}
}
export function entry(place,memory,user){
  const {title,host}=identity(place)
  memory.firstDay??=user.day
  memory.lastKm=user.km
  memory.title=title
  memory.host=host
  memory.region=place.region
  memory.visits++
  memory.day=user.day
}
export function fieldNotes(user){
  return Object.values(user.places).filter(m=>m.title&&m.visits)
    .sort((a,b)=>b.day-a.day||b.lastKm-a.lastKm)
    .map(m=>[
      m.title+' · '+m.region,
      ['Day '+m.day,Number(m.lastKm).toFixed(1)+' km',m.host,m.visits>1?m.visits+' visits':'',
        m.sets?m.sets+(m.sets===1?' set':' sets'):'',m.prints?m.prints+(m.prints===1?' print':' prints'):''].filter(Boolean).join(' · ')
    ])
}
