// planets.json, indexed once at start-up. Everything the game says about a world comes from here.
export const data = { worlds: {}, order: [], cards: {}, byWorld: {}, total: 0, quizzes: {}, notes: {} };

export function indexData(json) {
  data.worlds = json.worlds;
  data.order = json.order;
  data.notes = json.notes || {};
  data.rarities = json.rarities;
  data.categories = json.categories;
  for (const id of json.order) {
    const w = json.worlds[id];
    w.id = id;
    data.byWorld[id] = (w.cards || []).map((c) => {
      c.world = id;
      data.cards[c.id] = c;
      return c;
    });
    data.quizzes[id] = w.quiz || null;
  }
  data.total = Object.keys(data.cards).length;
  return data;
}

/** Moons of a world, in display order. */
export const moonsOf = (id) => data.order.filter((k) => data.worlds[k].parent === id);
