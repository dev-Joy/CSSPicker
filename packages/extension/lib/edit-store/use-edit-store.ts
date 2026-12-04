import { useContext } from 'react';
import { EditStoreContext, type EditStore } from './store-context';

// 편집 스토어 접근 훅. Provider 밖에서 사용하면 즉시 실패해 조용한 no-op 을 막는다.

export const useEditStore = (): EditStore => {
  const store = useContext(EditStoreContext);
  if (store === null) {
    throw new Error('EditStoreProvider 안에서만 useEditStore 를 사용할 수 있습니다.');
  }
  return store;
};
