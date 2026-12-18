// What each state means, in the words the UI uses everywhere.
export const STATE = {
  question: { label: 'Question for you', short: 'Question', head: 'It has a question for you', icon: '?' },
  stuck: { label: 'Stuck', short: 'Stuck', head: "It's stuck and needs a hand", icon: 'X' },
  review: { label: 'Something to show', short: 'To review', head: 'It has something to show you', icon: '!' },
  working: { label: 'Working', short: 'Working', head: 'Working on it', icon: '⌨' },
  done: { label: 'Just finished', short: 'Done', head: 'Finished, nothing needed from you', icon: '✓' },
  cafeteria: { label: 'On a break', short: 'Cafeteria', head: 'Finished a while ago, nothing assigned', icon: '☕' },
  alumni: { label: 'Gone home', short: 'Old', head: 'An older session', icon: '·' },
  boss: { label: 'Project coordinator', short: 'Boss', head: 'The project coordinator', icon: '★' },
};

export const ago = (t) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
export const folderOf = (p) => (p || '').split(/[\\/]/).filter(Boolean).pop() || '';
