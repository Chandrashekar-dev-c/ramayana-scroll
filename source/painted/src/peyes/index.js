// Rama's eyes cut from his painted reference faces (face-rama thread, tools/rama_cut.py): live layers per eye
import { makeEye } from '../painteyes.js';
import META from './rama-eyes.json';
import front_whole from './rama-front-whole.png';
import front_upper from './rama-front-upper.png';
import front_lower from './rama-front-lower.png';
import front_ball from './rama-front-ball.png';
import front_iris from './rama-front-iris.png';
import front_lash from './rama-front-lash.png';
import front_shade from './rama-front-shade.png';
import frontR_whole from './rama-frontR-whole.png';
import frontR_upper from './rama-frontR-upper.png';
import frontR_lower from './rama-frontR-lower.png';
import frontR_ball from './rama-frontR-ball.png';
import frontR_iris from './rama-frontR-iris.png';
import frontR_lash from './rama-frontR-lash.png';
import frontR_shade from './rama-frontR-shade.png';
import qNear_whole from './rama-qNear-whole.png';
import qNear_upper from './rama-qNear-upper.png';
import qNear_lower from './rama-qNear-lower.png';
import qNear_ball from './rama-qNear-ball.png';
import qNear_iris from './rama-qNear-iris.png';
import qNear_lash from './rama-qNear-lash.png';
import qNear_shade from './rama-qNear-shade.png';
import qFar_whole from './rama-qFar-whole.png';
import qFar_upper from './rama-qFar-upper.png';
import qFar_lower from './rama-qFar-lower.png';
import qFar_ball from './rama-qFar-ball.png';
import qFar_iris from './rama-qFar-iris.png';
import qFar_lash from './rama-qFar-lash.png';
import qFar_shade from './rama-qFar-shade.png';
import side_whole from './rama-side-whole.png';
import side_upper from './rama-side-upper.png';
import side_lower from './rama-side-lower.png';
import side_ball from './rama-side-ball.png';
import side_iris from './rama-side-iris.png';
import side_lash from './rama-side-lash.png';
import side_shade from './rama-side-shade.png';
const SRC = {
  front: { whole: front_whole, upper: front_upper, lower: front_lower, ball: front_ball, iris: front_iris, lash: front_lash, shade: front_shade },
  frontR: { whole: frontR_whole, upper: frontR_upper, lower: frontR_lower, ball: frontR_ball, iris: frontR_iris, lash: frontR_lash, shade: frontR_shade },
  qNear: { whole: qNear_whole, upper: qNear_upper, lower: qNear_lower, ball: qNear_ball, iris: qNear_iris, lash: qNear_lash, shade: qNear_shade },
  qFar: { whole: qFar_whole, upper: qFar_upper, lower: qFar_lower, ball: qFar_ball, iris: qFar_iris, lash: qFar_lash, shade: qFar_shade },
  side: { whole: side_whole, upper: side_upper, lower: side_lower, ball: side_ball, iris: side_iris, lash: side_lash, shade: side_shade },
};
const load = (s) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; });
/** resolves to { key: makeEye(...) } once every layer has loaded */
export const RAMA_EYES = Promise.all(Object.entries(SRC).map(async ([k, im]) => {
  const imgs = {}; for (const n in im) imgs[n] = await load(im[n]);
  return [k, makeEye({ ...META[k], key: k }, imgs)];
})).then(Object.fromEntries);
import SITA_META from './sita-eyes.json';
import s_front_whole from './sita-front-whole.png';
import s_front_upper from './sita-front-upper.png';
import s_front_lower from './sita-front-lower.png';
import s_front_ball from './sita-front-ball.png';
import s_front_iris from './sita-front-iris.png';
import s_frontR_whole from './sita-frontR-whole.png';
import s_frontR_upper from './sita-frontR-upper.png';
import s_frontR_lower from './sita-frontR-lower.png';
import s_frontR_ball from './sita-frontR-ball.png';
import s_frontR_iris from './sita-frontR-iris.png';
import s_qNear_whole from './sita-qNear-whole.png';
import s_qNear_upper from './sita-qNear-upper.png';
import s_qNear_lower from './sita-qNear-lower.png';
import s_qNear_ball from './sita-qNear-ball.png';
import s_qNear_iris from './sita-qNear-iris.png';
import s_qFar_whole from './sita-qFar-whole.png';
import s_qFar_upper from './sita-qFar-upper.png';
import s_qFar_lower from './sita-qFar-lower.png';
import s_qFar_ball from './sita-qFar-ball.png';
import s_qFar_iris from './sita-qFar-iris.png';
import s_side_whole from './sita-side-whole.png';
import s_side_upper from './sita-side-upper.png';
import s_side_lower from './sita-side-lower.png';
import s_side_ball from './sita-side-ball.png';
import s_side_iris from './sita-side-iris.png';
const SITA_SRC = {
  front: { whole: s_front_whole, upper: s_front_upper, lower: s_front_lower, ball: s_front_ball, iris: s_front_iris },
  frontR: { whole: s_frontR_whole, upper: s_frontR_upper, lower: s_frontR_lower, ball: s_frontR_ball, iris: s_frontR_iris },
  qNear: { whole: s_qNear_whole, upper: s_qNear_upper, lower: s_qNear_lower, ball: s_qNear_ball, iris: s_qNear_iris },
  qFar: { whole: s_qFar_whole, upper: s_qFar_upper, lower: s_qFar_lower, ball: s_qFar_ball, iris: s_qFar_iris },
  side: { whole: s_side_whole, upper: s_side_upper, lower: s_side_lower, ball: s_side_ball, iris: s_side_iris },
};
export const SITA_EYES = Promise.all(Object.entries(SITA_SRC).map(async ([k, im]) => {
  const imgs = {}; for (const n in im) imgs[n] = await load(im[n]);
  return [k, makeEye({ ...SITA_META[k], key: k }, imgs)];
})).then(Object.fromEntries);
import { makeMouth } from '../paintmouth.js';
import MOUTH_META from './mouth/rama-mouth.json';
import m_front_upper from './mouth/rama-front-upper.png';
import m_front_lower from './mouth/rama-front-lower.png';
import m_q_upper from './mouth/rama-q-upper.png';
import m_q_lower from './mouth/rama-q-lower.png';
import m_side_upper from './mouth/rama-side-upper.png';
import m_side_lower from './mouth/rama-side-lower.png';
const MOUTH_SRC = {
  front: { upper: m_front_upper, lower: m_front_lower },
  q: { upper: m_q_upper, lower: m_q_lower },
  side: { upper: m_side_upper, lower: m_side_lower },
};
export const RAMA_MOUTHS = Promise.all(Object.entries(MOUTH_SRC).map(async ([k, im]) => [k, makeMouth({ upper: await load(im.upper), lower: await load(im.lower) }, MOUTH_META[k])])).then(Object.fromEntries);
