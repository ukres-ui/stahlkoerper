/** Du: everything personal in one calm list (Version 2). The full design follows in the next step. */
import { href } from '../../app/router';
import { du as text } from '../../i18n/du.de';
import { Page } from '../components/base';
import { Row } from '../components/Row';

export function DuPage() {
  return (
    <Page title={text.title}>
      <div class="list panel">
        <Row icon="pulse" title={text.progress.title} sub={text.progress.sub} to={href('fortschritt')} />
        <Row icon="food" title={text.food.title} sub={text.food.sub} to={href('essen')} />
        <Row icon="body" title={text.muscles.title} sub={text.muscles.sub} to={href('muskeln')} />
        <Row icon="spark" title={text.forge.title} sub={text.forge.sub} to={href('schmiede')} />
        <Row icon="settings" title={text.settings.title} sub={text.settings.sub} to={href('einstellungen')} />
      </div>
    </Page>
  );
}
