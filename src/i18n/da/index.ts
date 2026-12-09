/**
 * All Danish texts, one file per area. The English texts are in ../en with the
 * same structure; the build fails if an English text is missing.
 */
import { account } from "./account";
import { audit } from "./audit";
import { auth } from "./auth";
import { card } from "./card";
import { common } from "./common";
import { competitors } from "./competitors";
import { customers } from "./customers";
import { excel } from "./excel";
import { importer } from "./importer";
import { labels } from "./labels";
import { map } from "./map";
import { reports } from "./reports";
import { sales } from "./sales";
import { settings } from "./settings";
import { today } from "./today";
import { users } from "./users";
import { validation } from "./validation";

export const da = {
  labels,
  common,
  auth,
  customers,
  map,
  card,
  competitors,
  sales,
  today,
  settings,
  account,
  users,
  reports,
  importer,
  excel,
  audit,
  validation,
};
