import { get, post, put, remove } from './services/dataService';

export default {
  get,
  post,
  put,
  delete: remove,
};
