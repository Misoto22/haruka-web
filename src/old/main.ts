/**
 * Where the page begins in browsers that cannot read the program as it is written, such as those of Samsung's televisions from
 * 2019 to 2022 (Chromium 63 to 85). `scripts/old.mjs` builds it, and writes the line in the head of the page that asks for it.
 */
import './patches';
import { gauge } from './gauge';
import { dress } from './sheet';

dress();
gauge();
// Only once everything that is missing has been added: the program uses it as soon as it arrives.
void import('../main').finally(() => { document.documentElement.style.visibility = ''; });
