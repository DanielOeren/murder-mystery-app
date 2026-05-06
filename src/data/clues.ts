export type Clue = {
  id: string;
  boxLabel: string;
  title: string;
  summary: string;
};

export const CLUES: Clue[] = [
  {
    id: '20000000-0000-0000-0000-000000000001',
    boxLabel: 'Clue 1',
    title: 'Burned memo',
    summary:
      'A partially burned memo suggests that someone altered the production numbers before they reached the regional authorities.',
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    boxLabel: 'Clue 2',
    title: 'Medical report',
    summary:
      'The medical report shows a pattern of illness among workers and nearby residents that was ignored by leadership.',
  },
  {
    id: '20000000-0000-0000-0000-000000000003',
    boxLabel: 'Clue 3',
    title: 'Security log',
    summary:
      'The security log shows that someone entered the restricted control room shortly before the incident.',
  },
  {
    id: '20000000-0000-0000-0000-000000000004',
    boxLabel: 'Clue 4',
    title: 'Director’s note',
    summary:
      'The director appears to have known that the facility was operating beyond safe limits, but continued to report acceptable figures.',
  },
  {
    id: '20000000-0000-0000-0000-000000000005',
    boxLabel: 'Clue 5',
    title: 'Strange keycard',
    summary:
      'The keycard belongs to a person who should not have had access to the laboratory wing.',
  },
  {
    id: '20000000-0000-0000-0000-000000000006',
    boxLabel: 'Clue 6',
    title: 'Hidden radio message',
    summary:
      'A hidden radio message suggests that the military had direct involvement in pressuring the facility.',
  },
];