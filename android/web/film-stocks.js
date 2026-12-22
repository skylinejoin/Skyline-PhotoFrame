export const filmGroups = [
  ['乐凯', [
    ['lucky', '乐凯 Lucky'],
    ['lucky-shd100', '乐凯 SHD 100'],
    ['lucky-shd400', '乐凯 SHD 400'],
    ['lucky-color200', '乐凯 彩韵 200'],
    ['lucky-c400', '乐凯 C400'],
    ['lucky-yingzhe100', '乐凯 影者 100'],
  ]],
  ['柯达 Kodak', [
    ['kodak-gold200', 'Kodak Gold 200'],
    ['kodak-portra160', 'Kodak Portra 160'],
    ['kodak-portra400', 'Kodak Portra 400'],
    ['kodak-portra800', 'Kodak Portra 800'],
    ['kodak-ultramax400', 'Kodak UltraMax 400'],
    ['kodak-colorplus200', 'Kodak ColorPlus 200'],
    ['kodak-ektar100', 'Kodak Ektar 100'],
    ['kodak-trix400', 'Kodak Tri-X 400'],
    ['kodak-ektachrome', 'Kodak Ektachrome E100'],
  ]],
  ['富士 FUJIFILM', [
    ['fuji-c200', 'Fujicolor C200'],
    ['fuji-superia400', 'Fujicolor Superia X-TRA 400'],
    ['fuji-pro400h', 'Fujicolor Pro 400H'],
    ['fuji-acros100', 'Fujifilm Neopan 100 Acros II'],
    ['fuji-velvia50', 'Fujichrome Velvia 50'],
    ['fuji-provia100f', 'Fujichrome Provia 100F'],
  ]],
  ['Ilford／Kentmere', [
    ['ilford-hp5', 'Ilford HP5 Plus 400'],
    ['ilford-fp4', 'Ilford FP4 Plus 125'],
    ['ilford-delta400', 'Ilford Delta 400'],
    ['kentmere-400', 'Kentmere Pan 400'],
  ]],
  ['CineStill', [
    ['cinestill-800t', 'CineStill 800T'],
    ['cinestill-400d', 'CineStill 400Dynamic'],
  ]],
]

export const filmLabels = new Map(filmGroups.flatMap(([, stocks]) => stocks))
