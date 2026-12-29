/** What the visitor is doing right now. controls.js writes it, the 3D sections read it every frame. */
export const live = {
  pouring: false,     // the pour button is held
  water: 0,           // 0 to 1, how much has been poured
  farm: null,         // farm whose postcard is open: zege, huila, jilotepeque
  bag: 'huila',       // bag chosen in the shop
}
