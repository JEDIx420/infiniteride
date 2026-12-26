// Collect selected in-engine frames after completing the documented browser
// exercises. Use the same capture names, or pass a different root directory.
import {copyFileSync,existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
const source=process.argv[2]||'captures',dir='docs/review'
const files={
  checked:'chase.jpg intro.jpg report.json',
  timing:'frames.json',
  trip:'laptop.jpg performance.jpg parked.jpg wall.jpg day.json',
  scenery:'beacon.jpg forest.jpg town.jpg ferry.jpg plateau.jpg',
  onfoot:'inside.jpg',
  portrait:'chase.jpg:mobile.jpg',
  horizontal:'performance.jpg:landscape.jpg',
  pad:'laptop.jpg:tablet.jpg',
  ortho:'left.jpg right.jpg top.jpg front.jpg rear.jpg quarter.jpg lock-left.jpg lock-right.jpg stand.jpg portrait.jpg',
  distance:'soak.json'
}
const copies=[]
for(const [folder,list] of Object.entries(files)){
  for(const entry of list.split(' ')){
    const [name,to=name]=entry.split(':')
    const path=join(source,folder,name)
    if(!existsSync(path))throw Error('Missing review frame '+path)
    copies.push([path,join(dir,to)])
  }
}
mkdirSync(dir,{recursive:true})
for(const [src,dst] of copies)copyFileSync(src,dst)
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24','-i',join(source,'ortho','spin%03d.jpg'),
  '-frames:v','96','-vcodec','libx264','-pix_fmt','yuv420p','-crf','17','-movflags','+faststart',join(dir,'turntable.mp4')])
console.log(copies.length+' captures and four-second model inspection movie collected')
