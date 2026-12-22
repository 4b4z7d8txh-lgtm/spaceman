// Two quizzes per world. Passing either one earns its bonus card.
import { h, icon, clear } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { save, recordQuiz, hasCard } from '../app/store.js';
import { nudge, defaultLevel } from '../app/level.js';
import { render } from '../app/units.js';
import { speech } from '../audio/speech.js';

const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
export const passMark = (n) => Math.ceil(n * 0.6);

export function showQuiz(app, world) {
  const { ui, audio, game } = app,
    w = data.worlds[world],
    quiz = data.quizzes[world];
  let entry;
  if (!quiz) return;
  const body = h('div.scroll.quiz');
  let prize = null; // a bonus card that was won but not picked up yet
  const claim = (quiet) => {
    const id = prize;
    prize = null;
    if (id) game.collect(id, { quiet });
  };
  const bonus = (tier) => data.byWorld[world].find((c) => c.quiz === tier);

  const intro = () => {
    claim(true);
    clear(body).append(
      h('p.lead', `Two quizzes about ${w.name}. Pass one to win its bonus card.`),
      h(
        'div.tiers',
        null,
        ['explorer', 'scientist'].map((tier) => {
          const qs = quiz[tier],
            best = save.quiz[world]?.[tier],
            card = bonus(tier),
            won = card && hasCard(card.id);
          return h(
            'button.tier',
            { type: 'button', autofocus: defaultLevel() === tier, onclick: () => run(tier) },
            h('b', tier === 'explorer' ? 'Explorer' : 'Scientist'),
            h('span', tier === 'explorer' ? 'Quick questions in simple words.' : 'Harder questions with figures and reasons.'),
            h('small', `${qs.length} questions. ${passMark(qs.length)} right to pass.`),
            h(
              'small.res',
              won
                ? `Bonus card won. Best score ${best?.score ?? qs.length} of ${qs.length}.`
                : best
                  ? `Best score ${best.score} of ${qs.length}`
                  : 'Bonus card waiting'
            )
          );
        })
      )
    );
  };

  const run = (tier) => {
    const qs = shuffle(quiz[tier]);
    let i = 0,
      score = 0;
    const ask = () => {
      const q = qs[i],
        opts = shuffle(q.a.map((t, k) => ({ t: render(t), ok: k === 0 }))),
        out = h('div.verdict', { role: 'status' });
      const next = h(
        'button.btn.primary',
        {
          type: 'button',
          hidden: true,
          onclick: () => {
            speech.stop();
            if (++i < qs.length) ask();
            else finish();
          }
        },
        i + 1 < qs.length ? 'Next question' : 'See result'
      );
      const buttons = opts.map((o) => {
        const b = h('button.opt', { type: 'button', onclick: () => choose(o, b) }, h('span', o.t));
        o.el = b;
        return b;
      });
      const choose = (o) => {
        if (o.ok) score++;
        audio.play(o.ok ? 'right' : 'wrong');
        for (const p of opts) {
          p.el.disabled = true;
          if (p.ok) {
            p.el.classList.add('right');
            p.el.append(icon('check'));
          } else if (p === o) p.el.classList.add('wrong');
        }
        out.append(h('b', o.ok ? 'Correct.' : 'Not quite.'), ` ${render(q.why)}`);
        next.hidden = false;
        next.focus();
      };
      const say = speech.available
        ? h(
            'button.iconbtn',
            {
              type: 'button',
              'aria-label': 'Read the question aloud',
              title: 'Read aloud',
              onclick: () =>
                speech.toggle(
                  `${render(q.q, 'speech')} ${opts.map((o, k) => `${'A B C D'.split(' ')[k]}. ${o.t}.`).join(' ')}`,
                  'quiz'
                )
            },
            icon('read')
          )
        : null;
      clear(body).append(
        h(
          'div.qhead',
          null,
          h('span.num', `Question ${i + 1} of ${qs.length}`),
          h(
            'span.dots',
            { 'aria-hidden': 'true' },
            qs.map((_, k) => h(k < i ? 'i.on' : k === i ? 'i.now' : 'i'))
          ),
          say
        ),
        h('h3', { tabindex: '-1' }, render(q.q)),
        h('div.opts', buttons),
        out,
        next
      );
      body.scrollTop = 0;
      body.querySelector('h3').focus({ preventScroll: true });
    };
    const finish = () => {
      recordQuiz(world, tier, score, qs.length);
      const pass = score >= passMark(qs.length),
        card = bonus(tier);
      if (tier === 'scientist') nudge(pass ? 2 : -1);
      game.log(`${w.name} quiz, ${tier === 'explorer' ? 'Explorer' : 'Scientist'} level: ${score} of ${qs.length}.`, 'Quiz');
      const fresh = pass && card && !hasCard(card.id);
      if (fresh) prize = card.id;
      if (pass) audio.play('done');
      const go = fresh
        ? h(
            'button.btn.primary',
            {
              type: 'button',
              onclick: () => {
                claim(false);
                entry.close();
              }
            },
            'Collect your bonus card'
          )
        : h('button.btn.primary', { type: 'button', onclick: () => run(tier) }, 'Try again');
      clear(body).append(
        h('p.big.num', `${score} of ${qs.length}`),
        h(
          'p.lead',
          pass
            ? score === qs.length
              ? 'Every answer right.'
              : 'Passed.'
            : `You need ${passMark(qs.length)} to pass. The cards from ${w.name} hold the answers.`
        ),
        h(
          'div.row',
          null,
          go,
          h('button.btn', { type: 'button', onclick: intro }, 'Choose a quiz'),
          h('button.btn.quiet', { type: 'button', onclick: () => entry.close() }, 'Close')
        )
      );
      go.focus();
    };
    ask();
  };
  entry = ui.open(panel(`${w.name} quiz`, body, { cls: 'mid', onclose: () => entry.close() }), {
    label: `${w.name} quiz`,
    onClose: () => {
      claim(true);
      speech.stop();
      audio.play('close');
    }
  });
  intro();
}
