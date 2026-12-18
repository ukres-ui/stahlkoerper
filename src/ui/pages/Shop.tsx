/**
 * The Schmiede (Version 2): what Funken are good for, in three clear parts.
 * Shop = things you choose, Schmiede = recipes that make things the shop does not sell, Sammlung = what you have.
 * The Funken account sits on top of all three.
 */
import { useState } from 'preact/hooks';
import type { ShopSlot } from '../../domain/types';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { Icon } from '../design/icons';
import { Page, Segmented } from '../components/base';
import { LootSection } from '../loot/LootSection';
import { closedChests } from '../loot/actions';
import { useSession } from '../remember';
import { Account, EarnSheet } from '../shop/Account';
import { CollectionTab } from '../shop/Collection';
import { ForgeTab } from '../shop/Forge';
import { ItemSheet } from '../shop/ItemSheet';
import { Looks } from '../shop/Looks';

type Tab = 'shop' | 'forge' | 'collection';

export function ShopPage() {
  const [tab, setTab] = useSession<Tab>('schmiede-tab', 'shop');
  const [bench, setBench] = useSession<ShopSlot>('schmiede-bench', 'accent');
  const [open, setOpen] = useState<string>();
  const [earn, setEarn] = useState(false);
  // Earned chests must stay reachable (their Funken are part of the balance), so the section shows while one waits.
  const chests = closedChests().length;
  const [loot, setLoot] = useState(false);

  const goBench = (b: ShopSlot) => {
    setBench(b);
    setTab('shop');
  };

  return (
    <Page title={<span class="pg-title">{text.title}</span>} backTo="du">
      <Account onEarn={() => setEarn(true)} />
      {chests > 0 && (
        <section class="sh-block">
          <div class="sh-list">
            <button type="button" class="sh-row" aria-expanded={loot} onClick={() => setLoot(!loot)}>
              <span class="sh-disc">
                <Icon name="sparkles" size={22} />
              </span>
              <span class="sh-row-main">
                <span class="sh-row-title">{text.chests.title}</span>
                <span class="sh-row-sub">{text.chests.waiting(chests)}</span>
              </span>
              <Icon name={loot ? 'up' : 'down'} size={20} class="sh-arrow" />
            </button>
          </div>
          {loot && <LootSection />}
        </section>
      )}
      <Segmented<Tab>
        label={text.tabs.label}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'shop', label: text.tabs.shop },
          { value: 'forge', label: text.tabs.forge },
          { value: 'collection', label: text.tabs.collection },
        ]}
      />
      {tab === 'shop' && <Looks bench={bench} onBench={setBench} onOpen={setOpen} />}
      {tab === 'forge' && <ForgeTab onOpen={setOpen} />}
      {tab === 'collection' && <CollectionTab onOpen={setOpen} onBench={goBench} />}
      {open && <ItemSheet id={open} onClose={() => setOpen(undefined)} onOpen={setOpen} />}
      {earn && <EarnSheet onClose={() => setEarn(false)} />}
    </Page>
  );
}
