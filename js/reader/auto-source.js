import {editionsFor} from './sources.js';
import {freeEdition} from '../free-editions.js';
import {readingTarget} from '../reading-url.js';

const LANG=Object.freeze({
 ru:'русский',en:'английский',pl:'польский',fr:'французский',de:'немецкий',
 es:'испанский',uk:'украинский',it:'итальянский',be:'белорусский'
});
export function sourceLanguage(raw){
 const key=String(raw||'').trim().toLowerCase();
 return LANG[key]||(Object.values(LANG).includes(key)?key:null);
}
export const editionHash=e=>e?.hash||e?.parts?.[0]?.hash||null;
const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const checked=e=>e?.format==='TXT'&&(validHash(e.hash)||Array.isArray(e.parts)&&!!e.parts.length&&e.parts.every(p=>validHash(p.hash)));
const identity=book=>({title:book?.meta?.titleRu||book?.meta?.titleOrig||book?.title,author:book?.meta?.author||book?.author});
export function autoOptions(book){
 const language=book?.language?sourceLanguage(book.language)||'не указан':'русский';
 // A chosen external edition (including one specified by ISBN) cannot be
 // silently replaced by a different publisher/translation for the same work.
 return {language,hash:editionHash(book?.fileRecord),
  respectEdition:!!(book?.fileRecord||book?.editionKey||book?.isbn?.length),
  access:book?.access==='file'&&!book.fileRecord?'library':book?.access||(book?.free?'online':null)};
}
export function lookupAutoEdition(book,options=autoOptions(book)){
 const {title,author}=identity(book);
 if(!title||!author||options.respectEdition&&!validHash(options.hash))return null;
 const language=options.language?sourceLanguage(options.language):'русский';
 if(!language)return null;
 // Never download any URL from search metadata, an OPF, user link, or remote API.
 // Resolve only the exact, approved locally bundled title + author + language + optional hash.
 const candidates=editionsFor(title,author).filter(e=>e.language===language&&checked(e)&&(!options.hash||editionHash(e)===options.hash));
 return candidates.length===1?candidates[0]:null;
}
export function findAutoEdition(book,language){
 const opts=autoOptions(book);if(language)opts.language=sourceLanguage(language)||'не указан';
 return lookupAutoEdition(book,opts);
}
export function explainAvailability(book,options=autoOptions(book)){
 const edition=lookupAutoEdition(book,options);
 if(edition)return {status:'queued',language:edition.language,provider:edition.provider};
 const language=sourceLanguage(options.language)||'русский';
 const {title,author}=identity(book),alternatives=editionsFor(title,author);
 const access=options?.access||book?.access;
 const online=book?.free||readingTarget(book?.user?.readingUrl)||freeEdition(title,author);
 const reason=access==='excerpt'||access==='preview'?'preview':
  access==='paid'?'paid':access==='writing'?'writing':
  access==='library'?'external':options.respectEdition?'edition':
  online||access==='online'?'online':
  alternatives.some(checked)?'language':access==='catalog'?'catalog':'missing';
 return {status:'no_file',language,reason};
}
export function autoAvailability(book,language){
 const opts=autoOptions(book);if(language)opts.language=sourceLanguage(language)||'не указан';
 return explainAvailability(book,opts);
}
