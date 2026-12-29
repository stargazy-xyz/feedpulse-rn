// @ts-nocheck — リポジトリ根のファイルを読む回帰テスト（Node 組み込みモジュール）
import { readFileSync } from 'fs';
import { join, resolve } from 'path';

const ROOT = resolve(__dirname, '../..');

describe('ネイティブ同梱物', () => {
  test('PrivacyInfo.xcprivacy に UserDefaults の CA92.1 がある', () => {
    const xml = readFileSync(join(ROOT, 'ios/PrivacyInfo.xcprivacy'), 'utf8');
    expect(xml).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
    expect(xml).toContain('<string>CA92.1</string>');
    const podspec = readFileSync(join(ROOT, 'feedpulse-react-native.podspec'), 'utf8');
    expect(podspec).toContain('PrivacyInfo.xcprivacy');
    expect(podspec).toContain('resource_bundles');
  });

  test('FeedpulsePicker.swift は assertion の一時失敗では鍵を捨てない', () => {
    const swift = readFileSync(join(ROOT, 'ios/FeedpulsePicker.swift'), 'utf8');
    expect(swift).toContain('isInvalidAppAttestKey');
    expect(swift).toContain('com.apple.devicecheck.error');
    expect(swift).toContain('generateAssertion failed');
    expect(swift).toMatch(/isInvalidAppAttestKey\(error\)[\s\S]*removeObject\(forKey: Self\.keyIdDefaultsKey\)/);
  });

  test('README と android/build.gradle のネイティブ SDK 版が一致する', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const gradle = readFileSync(join(ROOT, 'android/build.gradle'), 'utf8');
    const picker = gradle.match(/feedpulse-picker:(\d+\.\d+\.\d+)/)?.[1];
    expect(picker).toBeTruthy();
    expect(readme).toContain(`feedpulse-picker:${picker}`);
    expect(readme).toContain("tag => '0.4.0'");
  });

  test('android/build.gradle の compileSdk が feedpulse-picker 0.5.0 の要求（37.2）を満たす', () => {
    const gradle = readFileSync(join(ROOT, 'android/build.gradle'), 'utf8');
    expect(gradle).toMatch(/minorApiLevel\s*=\s*2/);
    expect(gradle).toMatch(/release\(37\)/);
  });
});