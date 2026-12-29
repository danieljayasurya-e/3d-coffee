/** The three farms: a peak, a photo and a bag each. */
export const FARMS = {
  zege: { name: 'Zege', place: 'Lake Tana, Ethiopia', height: '1,800 m', taste: 'Jasmine, lemon and black tea', roast: 'Light', price: 16, colour: '#F7B6C2', accent: '#B80F2E', alt: 'Coffee branches heavy with fruit beside Lake Tana' },
  huila: { name: 'Huila', place: 'Pitalito, Colombia', height: '1,500 m', taste: 'Caramel, red apple and orange', roast: 'Medium', price: 15, colour: '#B80F2E', accent: '#F7B6C2', alt: 'A coffee farm in the green hills of Pitalito' },
  jilotepeque: { name: 'Jilotepeque', place: 'San Martín Jilotepeque, Guatemala', height: '1,700 m', taste: 'Dark chocolate, walnut and plum', roast: 'Dark', price: 15, colour: '#0F4A33', accent: '#C98A3B', alt: 'A day’s harvest of coffee cherries in San Martín Jilotepeque' },
}
export const bagFor = (roast) => (roast <= 0.34 ? 'zege' : roast <= 0.67 ? 'huila' : 'jilotepeque')
