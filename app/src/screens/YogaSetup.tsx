import { useState } from 'react';
import { InfoButton, InfoSheet, type InfoSection } from '../components/InfoSheet';
import { YogaIcon } from '../components/Icons';
import { unlockAudio } from '../coach/audio';
import { buildYogaSession, flowFor, flowSeconds, type YogaKind } from '../engine/yoga';
import { newId, type AppData } from '../store';

interface FlowCard {
  kind: YogaKind;
  title: string;
  about: string;
  description: string;
  blocks: string[];
}

const CARDS: FlowCard[] = [
  {
    kind: 'full',
    title: 'Full flow',
    about: 'about 90 min',
    description: 'The whole class: warm-up, standing flow, balance, floor work, core and rest.',
    blocks: [
      'Warm-up: seated and floor poses, then three sun salutation rounds',
      'Twelve standing sequences, each followed by a vinyasa',
      'Balance: Tree, Dancer and the standing leg extension',
      'Floor work: Crane, twists, Frog, Bridge, Plow, Shoulder Stand and folds',
      'Core circuit: seven moves',
      'Closing: Happy Baby, Child\u2019s Pose, Corpse Pose and three Oms',
    ],
  },
  {
    kind: 'short',
    title: 'Short flow',
    about: 'about 30 min',
    description: 'A shorter class with the same shape.',
    blocks: [
      'Warm-up: seated and floor poses, then one sun salutation round',
      'Four standing sequences, each followed by a vinyasa',
      'Balance: Tree and Dancer',
      'Floor work: Bridge, Seated Twist and folds',
      'Core circuit: Boat, Half Boat and Scissor Legs',
      'Closing: Happy Baby, Corpse Pose and three Oms',
    ],
  },
];

const poseCount = (kind: YogaKind) => flowFor(kind).length;

function infoSections(card: FlowCard): InfoSection[] {
  const minutes = Math.round(flowSeconds(flowFor(card.kind)) / 60);
  return [
    { heading: "What's in it", items: card.blocks },
    { heading: 'How long', body: `About ${minutes} minutes, ${poseCount(card.kind)} poses.` },
    { heading: 'How it works', body: 'A timer holds each pose and switches sides for you. You can pause or skip a pose at any time.' },
  ];
}

export function YogaSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [info, setInfo] = useState<FlowCard | null>(null);

  function start(kind: YogaKind) {
    unlockAudio();
    data.setActive(buildYogaSession(kind, newId(), new Date()));
  }

  return (
    <div className="yoga-setup">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Yoga</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Guided flows
      </p>
      <div className="yoga-cards">
        {CARDS.map((c) => (
          <div key={c.kind} className="card yoga-card">
            <button type="button" className="yoga-start" aria-label={`Start ${c.title}`} onClick={() => start(c.kind)}>
              <span className="choice-icon">
                <YogaIcon size={56} strokeWidth={1.5} />
              </span>
              <span className="choice-title">{c.title}</span>
              <span className="yoga-length">
                {c.about} · {poseCount(c.kind)} poses
              </span>
              <span className="muted small">{c.description}</span>
            </button>
            <span className="yoga-info">
              <InfoButton label={`About ${c.title}`} onClick={() => setInfo(c)} />
            </span>
          </div>
        ))}
      </div>
      {info && <InfoSheet title={info.title} subtitle={`${info.about} · ${poseCount(info.kind)} poses`} sections={infoSections(info)} footer="Based on traditional yoga poses." onClose={() => setInfo(null)} />}
    </div>
  );
}
