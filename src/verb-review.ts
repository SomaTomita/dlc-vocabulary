import presentVerbForms from '../content/verb-forms.json';
import { normalize, shuffle } from './quiz';

type VerbSlot = 'ik' | 'jij' | 'u' | 'hij' | 'plural' | 'question';

export type Exercise = {
  title: string;
  prompt: string;
  cue?: string;
  answers: string[];
  distractors?: string[];
};

const present: Record<string, Record<VerbSlot, string[]>> = presentVerbForms;
const subjects: [VerbSlot, string, string?][] = [
  ['ik', 'Ik'],
  ['jij', 'Jij'],
  ['hij', 'Hij'],
  ['plural', 'Wij'],
  ['question', 'jij'],
  ['u', 'U'],
  ['plural', 'Jullie'],
  ['hij', 'Zij', 'singular'],
  ['plural', 'Zij', 'plural'],
];

const verbContexts: Record<string, string> = {
  aandoen: 'het licht',
  aankomen: 'om negen uur',
  aantrekken: 'de jas',
  afspreken: 'met vrienden',
  binnenkomen: 'om negen uur',
  gaan: 'naar Brussel',
  klaarstaan: 'om zeven uur',
  komen: 'uit Leuven',
  kunnen: 'goed fietsen',
  meerijden: 'met een collega',
  moeten: 'om acht uur vertrekken',
  mogen: 'hier parkeren',
  opstaan: 'om zeven uur',
  oversteken: 'de straat',
  thuisblijven: 'dit weekend',
  thuiskomen: 'om zes uur',
  uitdoen: 'het licht',
  uittrekken: 'de jas',
  werken: 'in Leuven',
  willen: 'koffie drinken',
  wonen: 'in Brussel',
  zullen: 'morgen komen',
};

export function verbReview(id: string) {
  const forms = present[id];
  if (!forms) return [];
  return [
    ['ik', forms.ik],
    ['jij / je', forms.jij],
    ['u', forms.u],
    ['hij / zij (singular)', forms.hij],
    ['wij / jullie / zij (plural)', forms.plural],
    ['Question with jij', forms.question],
  ] as const;
}

export function verbExercise(id: string, dutch: string, index: number, withChoices: boolean): Exercise | undefined {
  const forms = present[id];
  if (!forms) return;
  const context = verbContexts[dutch];
  const step = index % (subjects.length + (context ? 2 : 0));
  if (context && step >= subjects.length) {
    const [verb, particle] = forms.jij[0].split(' ');
    const rest = particle ? `${context} ${particle}` : context;
    const interrogative = step === subjects.length;
    const answers = forms.question.flatMap(form => {
      const [inverted, end] = form.split(' ');
      const tail = end ? `${context} ${end}` : context;
      return ['jij', 'je'].map(subject => interrogative ? `${inverted} ${subject} ${tail}?` : `Morgen ${inverted} ${subject} ${tail}.`);
    });
    // Keep the time cue outside the sentence when the example already starts with a time.
    const beginsWithTime = /^(om |morgen\b)/.test(context);
    if (interrogative || !beginsWithTime) {
      return {
        title: interrogative ? 'Make a yes/no question' : 'Practise inversion',
        prompt: `Jij ${verb} ${rest}.`,
        cue: interrogative ? 'Start with the verb.' : 'Rewrite the sentence starting with Morgen.',
        answers,
      };
    }
  }
  const [slot, subject, number] = subjects[step % subjects.length];
  const answers = forms[slot];
  const separate = answers[0].includes(' ');
  const tail = context ? ' ' + context : '';
  const split = separate && (slot === 'question' || !!context);
  const title = slot === 'question' ? 'Present tense · question with jij' : 'Present tense' + (number ? ' · ' + number : '');
  const prompt = slot === 'question'
    ? `… ${subject}${tail}${split ? ' …' : ''}?`
    : `${subject} …${tail}${split ? ' …' : ''}.`;
  return {
    title, prompt, answers,
    cue: split ? 'Give the two missing parts in order.' : undefined,
    distractors: withChoices ? [...Object.values(forms).flat(), dutch] : undefined,
  };
}

export function normalizeAnswer(text: string) {
  return normalize(text).replace(/[.?!]+$/, '').trimEnd();
}

export function exerciseChoices(exercise: Exercise) {
  const answers = new Set(exercise.answers.map(normalizeAnswer));
  const others = [...new Set(exercise.distractors ?? [])].filter(value => !answers.has(normalizeAnswer(value)));
  return others.length ? shuffle([exercise.answers[0], ...shuffle(others).slice(0, 3)]) : [];
}

export function completedExercise(exercise: Exercise) {
  if (!exercise.prompt.includes('…')) return exercise.answers[0].charAt(0).toUpperCase() + exercise.answers[0].slice(1);
  const count = exercise.prompt.split('…').length - 1;
  const blanks = count === 1 ? exercise.answers.slice(0, 1) : exercise.answers[0].split(' ');
  const text = exercise.prompt.replaceAll('…', () => blanks.shift() ?? '').replace(/ +([.?!])/g, '$1');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
