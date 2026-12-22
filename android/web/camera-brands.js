export const cameraBrands = {
  dji: ['DJI', '大疆 DJI'],
  sony: ['SONY', '索尼 Sony'],
  fujifilm: ['FUJIFILM', '富士 FUJIFILM'],
  canon: ['Canon', '佳能 Canon'],
  nikon: ['NIKON', '尼康 Nikon'],
  leica: ['Leica', '徕卡 Leica'],
  hasselblad: ['Hasselblad', '哈苏 Hasselblad'],
  olympus: ['Olympus', '奥林巴斯 Olympus'],
  panasonic: ['Panasonic', '松下 Panasonic'],
  pentax: ['PENTAX', '宾得 PENTAX'],
  ricoh: ['RICOH', '理光 RICOH'],
  sigma: ['SIGMA', '适马 SIGMA'],
  songdian: ['SONGDIAN', '松典 SONGDIAN'],
  yashica: ['YASHICA', '雅西卡 Yashica'],
  minolta: ['Minolta', '美能达 Minolta'],
  rollei: ['Rollei', '禄来 Rollei'],
  mamiya: ['Mamiya', '玛米亚 Mamiya'],
  kodak: ['Kodak', '柯达 Kodak'],
  gopro: ['GoPro', 'GoPro'],
  contax: ['CONTAX', '康泰时 Contax（文字）', false],
  polaroid: ['Polaroid', '宝丽来 Polaroid（文字）', false],
  voigtlander: ['Voigtländer', '福伦达 Voigtländer（文字）', false],
  bronica: ['Bronica', '勃朗尼卡 Bronica（文字）', false],
  seagull: ['Seagull', '海鸥 Seagull（文字）', false],
  insta360: ['Insta360', '影石 Insta360（文字）', false],
}

export const cameraBrandIds = Object.keys(cameraBrands)
// Bundled camera trademarks are not distributed. Brand names remain available as text.
export const cameraLogoBrandIds = []

export function cameraLogoFile(brand, dark) {
  if (!cameraLogoBrandIds.includes(brand)) return ''
  return brand + (dark ? '-b.svg' : '-w.svg')
}
