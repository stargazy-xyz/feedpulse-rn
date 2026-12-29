jest.mock('react-native', () => ({ NativeModules: {}, Platform: { OS: 'ios' } }));

import { MemoryConfigStore, NativeConfigStore } from '../store';

test('NativeConfigStore のメモリ fallback はインスタンスをまたいで共有される', async () => {
  const a = new NativeConfigStore();
  const b = new NativeConfigStore();
  await a.write('fallback-key', 'shared-value');
  expect(await b.read('fallback-key')).toBe('shared-value');
});

test('MemoryConfigStore はインスタンスごとに独立', async () => {
  const a = new MemoryConfigStore();
  const b = new MemoryConfigStore();
  await a.write('k', 'v');
  expect(await b.read('k')).toBeNull();
});