import { el, button, icon, helpHint } from './dom.js';

/** A short, optional guide. Actions reuse the Workbench's existing navigation. */
export function mountGettingStarted({ host, actions, onWorkbench, onRepository, onPublishing, onLoom }) {
  const guide = el('div', null, 'getting-started');
  guide.append(
    el('p', 'A String is a collection. A knot is one record, and fields describe its values.'),
    el('p', 'Save draft keeps an unfinished Knot in this browser. Mark ready validates it for publication. Publish sends reviewed files to GitHub; GitHub Actions builds and deploys the website.', 'muted')
  );

  const connectionNode = el('p', '', 'small muted');
  connectionNode.setAttribute('aria-live', 'polite');
  guide.append(connectionNode);

  const steps = el('ol', null, 'start-steps');
  const items = [
    {
      title: 'Explore data',
      description: 'Choose a String, open a knot and try an edit. Use Fields to define its structure.',
      action: 'Open data', icon: 'workbench', run: onWorkbench
    },
    {
      title: 'Connect your repository',
      description: 'Use your own repository or fork. Connection details stay in this browser.',
      action: 'Repository', icon: 'code-branch', run: onRepository
    },
    {
      title: 'Publish your website',
      description: 'Set the homepage and pages, then review your saved drafts before publishing. Choose the website theme in Appearance.',
      action: 'Publishing', icon: 'cloud-arrow-up', run: onPublishing
    },
    {
      title: 'Make a weave',
      description: 'Configure a list, picker, counter or input control. Preview it, then place its embed in your HTML.',
      action: 'Open Loom', icon: 'loom', run: onLoom
    }
  ];

  for (const item of items) {
    const step = el('li');
    const text = el('div');
    text.append(el('h3', item.title), el('p', item.description, 'muted'));
    step.append(text, button(item.action, item.run, '', item.icon));
    steps.append(step);
  }
  guide.append(steps);

  const help = el('div', null, 'field-head start-help');
  help.append(
    el('span', 'Published files', 'small muted'),
    helpHint('The published site includes its YAML and Workbench. Page and Entry only settings control display, not privacy. Input controls save in the current browser; they do not send other visitors’ submissions to you.', 'Help: Published files')
  );
  guide.append(help);
  host.replaceChildren(guide);

  const setup = el('a', null, 'button quiet');
  setup.href = '../docs/?guide=getting-started';
  setup.target = '_blank';
  setup.rel = 'noopener';
  setup.append(icon('book'), el('span', 'Read setup guide'));
  actions.append(setup, el('span', null, 'grow'), button('Open Workbench', onWorkbench, 'primary', 'workbench'));
  return { connectionNode };
}
