/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as aiKeys from "../aiKeys.js";
import type * as aiModels from "../aiModels.js";
import type * as apiAccess from "../apiAccess.js";
import type * as apiKeys from "../apiKeys.js";
import type * as auth from "../auth.js";
import type * as birth from "../birth.js";
import type * as birthOffers from "../birthOffers.js";
import type * as crons from "../crons.js";
import type * as emails from "../emails.js";
import type * as eventLabels from "../eventLabels.js";
import type * as exportData from "../exportData.js";
import type * as giftAskRules from "../giftAskRules.js";
import type * as giftAsks from "../giftAsks.js";
import type * as giftHistory from "../giftHistory.js";
import type * as giftPush from "../giftPush.js";
import type * as hiddenPeople from "../hiddenPeople.js";
import type * as http from "../http.js";
import type * as ideaMarks from "../ideaMarks.js";
import type * as ideaPhotos from "../ideaPhotos.js";
import type * as importantDates from "../importantDates.js";
import type * as listUpdates from "../listUpdates.js";
import type * as lists from "../lists.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as people from "../people.js";
import type * as personShares from "../personShares.js";
import type * as photoMetadata from "../photoMetadata.js";
import type * as policyNotice from "../policyNotice.js";
import type * as publicApi from "../publicApi.js";
import type * as push from "../push.js";
import type * as pushMessage from "../pushMessage.js";
import type * as pushSend from "../pushSend.js";
import type * as rateLimit from "../rateLimit.js";
import type * as recommendationUsage from "../recommendationUsage.js";
import type * as recommendations from "../recommendations.js";
import type * as savedIdeas from "../savedIdeas.js";
import type * as settings from "../settings.js";
import type * as shareContacts from "../shareContacts.js";
import type * as unsubscribe from "../unsubscribe.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  aiKeys: typeof aiKeys;
  aiModels: typeof aiModels;
  apiAccess: typeof apiAccess;
  apiKeys: typeof apiKeys;
  auth: typeof auth;
  birth: typeof birth;
  birthOffers: typeof birthOffers;
  crons: typeof crons;
  emails: typeof emails;
  eventLabels: typeof eventLabels;
  exportData: typeof exportData;
  giftAskRules: typeof giftAskRules;
  giftAsks: typeof giftAsks;
  giftHistory: typeof giftHistory;
  giftPush: typeof giftPush;
  hiddenPeople: typeof hiddenPeople;
  http: typeof http;
  ideaMarks: typeof ideaMarks;
  ideaPhotos: typeof ideaPhotos;
  importantDates: typeof importantDates;
  listUpdates: typeof listUpdates;
  lists: typeof lists;
  migrations: typeof migrations;
  notifications: typeof notifications;
  people: typeof people;
  personShares: typeof personShares;
  photoMetadata: typeof photoMetadata;
  policyNotice: typeof policyNotice;
  publicApi: typeof publicApi;
  push: typeof push;
  pushMessage: typeof pushMessage;
  pushSend: typeof pushSend;
  rateLimit: typeof rateLimit;
  recommendationUsage: typeof recommendationUsage;
  recommendations: typeof recommendations;
  savedIdeas: typeof savedIdeas;
  settings: typeof settings;
  shareContacts: typeof shareContacts;
  unsubscribe: typeof unsubscribe;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
