// Durable player state. Geometry is never persisted or used as discovery evidence.
export const seed = 247
const ROOT = 'infinite-ride:2:'
export const profileKey = ROOT + seed
export function profile() {
  const fresh = { x: 0, z: 0, yaw: 0, km: 0, fuel: 100, cash: 18000, hour: 7.4,
    workHours: 0, gigs: 0, shots: [], muted: false, quality: 'auto' }
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey))
    if (saved && ['x', 'z', 'yaw', 'km', 'fuel', 'cash', 'hour'].every(k => Number.isFinite(saved[k])))
      return { ...fresh, ...saved }
  } catch { /* Private mode or unreadable previous session. */ }
  return fresh
}
export function save(user) {
  try { localStorage.setItem(profileKey, JSON.stringify(user)); return true }
  catch { return false }
}
export function work(user, seconds) {
  // One minute at a café is one billed in-game hour. No idle/offline catch-up.
  const hours = seconds / 60
  user.cash += hours * 750
  user.workHours += hours
  user.hour = (user.hour + hours) % 24
}
export function sell(user, id) {
  const shot = user.shots.find(s => s.id === id)
  if (!shot || shot.sold) return false
  shot.sold = true
  user.cash += 250
  return true
}

export function openStorage(onError) {
  let db
  const ready = new Promise(resolve => {
    try {
      const request = indexedDB.open('infinite-ride-local', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('journal')
      request.onsuccess = () => { db = request.result; resolve() }
      request.onerror = request.onblocked = () => { onError(); resolve() }
    } catch { onError(); resolve() }
  })
  async function access(key, value) {
    await ready
    if (!db) return undefined
    return new Promise(resolve => {
      try {
        const tx = db.transaction('journal', value === undefined ? 'readonly' : 'readwrite')
        const store = tx.objectStore('journal')
        const req = value === undefined ? store.get(key) : store.put(value, key)
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () => { onError(); resolve() }
      } catch { onError(); resolve() }
    })
  }
  return access
}

// 32x32 eight-metre cells per 256 m page. One bit per cell, 128 bytes of payload.
export class Discoveries {
  constructor(access, onChange = () => {}) {
    this.access = access
    this.onChange = onChange
    this.pages = new Map()
    this.px = this.pz = Infinity
  }
  page(i, j) {
    const id = profileKey + ':' + Math.floor(i/32) + ':' + Math.floor(j/32)
    let page = this.pages.get(id)
    if (!page) {
      page = { data: new Uint8Array(128), dirty: false, loaded: false }
      this.pages.set(id, page)
      this.access(id).then(old => {
        if (old) for (let n=0; n<128; n++) page.data[n] |= old[n]
        page.loaded = true
        this.onChange()
      })
    }
    return page
  }
  observe(x, z) {
    if (Math.hypot(x-this.px, z-this.pz) < 2) return
    this.px = x; this.pz = z
    const u = Math.floor(x/8), v = Math.floor(z/8)
    for (let a=-3; a<=3; a++) for (let b=-3;b<=3;b++) {
      const i=u+a, j=v+b
      if (Math.hypot(8*i+4-x, 8*j+4-z) > 23) continue
      const page = this.page(i,j), bit=(j&31)*32+(i&31)
      if (!(page.data[bit>>3] & (1<<(bit&7)))) {
        page.data[bit>>3] |= 1<<(bit&7)
        page.dirty = true
      }
    }
  }
  knows(x,z) {
    const i = Math.floor(x/8), j = Math.floor(z/8)
    const bit=(j&31)*32+(i&31)
    return !!(this.page(i,j).data[bit>>3] & (1<<(bit&7)))
  }
  flush() {
    for (const [id,page] of this.pages) {
      if (!page.loaded) continue
      if (page.dirty) {
        page.dirty = false
        this.access(id, page.data.slice()).then(key => {
          if (key === undefined) page.dirty = true
        })
      } else if (this.pages.size > 40) this.pages.delete(id)
    }
  }
}
