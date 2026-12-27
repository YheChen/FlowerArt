import { getFlower, getResolution } from "./catalog";
import { isCustom } from "./color";
import { PAPER, RIBBON } from "./ids";
import { cleanMessage, cleanName } from "./text";
import {
  LIMITS,
  type Bouquet,
  type ColorId,
  type FlowerId,
  type GreenName,
  type PaperId,
  type ResolutionId,
  type RibbonId,
  type Stem,
} from "./types";

/** Everything the builder can do to a bouquet, and how to take it back. */

export type TextField = "to" | "from" | "message";

type Snapshot = { bouquet: Bouquet; selected: number };

export type Draft = Snapshot & {
  /** Earlier versions, the latest one last. */
  past: Snapshot[];
  /** What the last change was made in. Typing in one field, moving the slider or trying colors in a picker counts as a single step. */
  busy: TextField | "resolution" | "color" | "paper" | "ribbon" | null;
};

export type DraftAction =
  | { type: "add"; flower: FlowerId }
  | { type: "select"; index: number }
  | { type: "recolor"; color: ColorId }
  | { type: "swap"; flower: FlowerId }
  | { type: "move"; by: -1 | 1 }
  | { type: "remove" }
  | { type: "paper"; paper: PaperId }
  | { type: "ribbon"; ribbon: RibbonId }
  | { type: "green"; green: GreenName; on: boolean }
  | { type: "resolution"; resolution: ResolutionId }
  | { type: "text"; field: TextField; text: string }
  | { type: "replace"; bouquet: Bouquet }
  /** Whatever comes next is a new step, even in the same place. */
  | { type: "settle" }
  | { type: "undo" };

const MAX_UNDO = 100;

export function emptyBouquet(seed: number): Bouquet {
  return {
    v: 1,
    seed,
    stems: [],
    greens: [],
    paper: PAPER.kraft,
    ribbon: RIBBON.crimson,
    to: "",
    from: "",
    message: "",
  };
}

export function startDraft(bouquet: Bouquet): Draft {
  return { bouquet, selected: bouquet.stems.length - 1, past: [], busy: null };
}

/** Another flower of the same kind starts in the color that the last one got. */
function colorFor(stems: Stem[], flower: FlowerId): ColorId {
  for (let i = stems.length - 1; i >= 0; i--) if (stems[i].f === flower) return stems[i].c;
  return getFlower(flower).defaultColor;
}

/** Saves the current version and moves on to the next one. */
function step(draft: Draft, change: Partial<Bouquet>, selected = draft.selected): Draft {
  const past = [...draft.past, { bouquet: draft.bouquet, selected: draft.selected }];
  if (past.length > MAX_UNDO) past.shift();
  return { bouquet: { ...draft.bouquet, ...change }, selected, past, busy: null };
}

/** Like `step`, but further changes in the same place belong to the same step. Without a place, every change is its own. */
function slide(draft: Draft, change: Partial<Bouquet>, place: Draft["busy"]): Draft {
  if (place !== null && draft.busy === place) return { ...draft, bouquet: { ...draft.bouquet, ...change } };
  return { ...step(draft, change), busy: place };
}

function changeStem(draft: Draft, stem: Stem, place: Draft["busy"] = null): Draft {
  const stems = [...draft.bouquet.stems];
  stems[draft.selected] = stem;
  return slide(draft, { stems }, place);
}

/** Returns the same object when an action changes nothing, so it never becomes an empty undo step. */
export function editDraft(draft: Draft, action: DraftAction): Draft {
  const { bouquet, selected } = draft;
  const { stems } = bouquet;
  const stem: Stem | undefined = stems[selected];

  switch (action.type) {
    case "add":
      if (stems.length >= LIMITS.maxStems) return draft;
      return step(draft, { stems: [...stems, { f: action.flower, c: colorFor(stems, action.flower) }] }, stems.length);

    case "select":
      return stems[action.index] ? { ...draft, selected: action.index, busy: null } : draft;

    case "recolor":
      if (!stem || stem.c === action.color) return draft;
      return changeStem(draft, { ...stem, c: action.color }, isCustom(action.color) ? "color" : null);

    case "swap": {
      if (!stem || stem.f === action.flower) return draft;
      // A color that somebody picked stays. A color that came with the flower goes with it.
      const natural = stem.c === getFlower(stem.f).defaultColor;
      return changeStem(draft, { f: action.flower, c: natural ? getFlower(action.flower).defaultColor : stem.c });
    }

    case "move": {
      const to = selected + action.by;
      if (!stem || !stems[to]) return draft;
      const next = [...stems];
      next[selected] = stems[to];
      next[to] = stem;
      return step(draft, { stems: next }, to);
    }

    case "remove": {
      if (!stem) return draft;
      const next = [...stems];
      next.splice(selected, 1);
      return step(draft, { stems: next }, Math.min(selected, next.length - 1));
    }

    case "paper":
      if (bouquet.paper === action.paper) return draft;
      return slide(draft, { paper: action.paper }, isCustom(action.paper) ? "paper" : null);

    case "ribbon":
      if (bouquet.ribbon === action.ribbon) return draft;
      return slide(draft, { ribbon: action.ribbon }, isCustom(action.ribbon) ? "ribbon" : null);

    case "green": {
      if (bouquet.greens.includes(action.green) === action.on) return draft;
      const greens = bouquet.greens.filter((green) => green !== action.green);
      if (action.on) greens.push(action.green);
      return step(draft, { greens });
    }

    case "resolution":
      if (getResolution(bouquet.resolution).id === action.resolution) return draft;
      return slide(draft, { resolution: action.resolution }, "resolution");

    case "text": {
      const { field } = action;
      const text = field === "message" ? cleanMessage(action.text) : cleanName(action.text);
      if (text === bouquet[field]) return draft;
      return slide(draft, { [field]: text }, field);
    }

    case "replace":
      return step(draft, action.bouquet, action.bouquet.stems.length - 1);

    case "settle":
      return draft.busy === null ? draft : { ...draft, busy: null };

    case "undo": {
      const last = draft.past.at(-1);
      return last ? { ...last, past: draft.past.slice(0, -1), busy: null } : draft;
    }
  }
}
