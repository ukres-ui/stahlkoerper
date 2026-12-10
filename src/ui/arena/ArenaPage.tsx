import { href } from '../../app/router';
import { Button, Empty } from '../components/base';

export function ArenaPage() {
  return (
    <main class="page">
      <Empty icon="map" title="Die Arena kommt mit dem nächsten Update." action={<Button href={href('heute')}>Zurück</Button>} />
    </main>
  );
}
