// What the visitor has chosen so far. null means they skipped that step.
export const DEFAULTS = Object.freeze({ roast: 0.5, water: 0.6, art: 'heart' })

const ROASTS = [[0.34, 'Light'], [0.67, 'Medium'], [1, 'Dark']]
const STRENGTHS = [[0.4, 'Short and strong'], [0.75, 'Balanced'], [1, 'Long and gentle']]
const label = (table, value) => table.find(([limit]) => value <= limit)[1]

export const emptyRecipe = () => ({ roast: null, water: null, art: null })

/** This visitor's choices. Change them with choose(). */
export const recipe = emptyRecipe()
const listeners = []
export const onChoice = (listener) => listeners.push(listener)
export function choose(step, value) {
  recipe[step] = value
  for (const listener of listeners) listener(recipe)
}

export const roastName = (roast) => label(ROASTS, roast)
export const pourName = (water) => label(STRENGTHS, water)
export const millilitres = (water) => Math.round((90 + water * 310) / 10) * 10

/** The cup they end up with, defaults filled in. */
export const finish = (recipe) => ({
  roast: recipe.roast ?? DEFAULTS.roast,
  water: recipe.water ?? DEFAULTS.water,
  art: recipe.art ?? DEFAULTS.art,
})

/** Rows for the "Your cup" panel. */
export const describe = ({ roast, water, art }) => [
  ['Roast', roast === null ? 'Not chosen yet' : label(ROASTS, roast)],
  ['Pour', water === null ? 'Not poured yet' : label(STRENGTHS, water)],
  ['Milk', art === null ? 'Nothing drawn yet' : 'Your drawing'],
]
