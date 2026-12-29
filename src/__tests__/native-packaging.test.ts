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

  test('ライブラリは compileSdk 37.2 で、AGP 9.4.0 未満なら分かるエラーで止める', () => {
    const gradle = readFileSync(join(ROOT, 'android/build.gradle'), 'utf8');
    expect(gradle).toMatch(/compileSdk\s*\{[\s\S]*release\(\s*37\s*\)[\s\S]*minorApiLevel\s*=\s*2/);
    expect(gradle).toMatch(/if\s*\(\s*feedpulseAgpOk\s*\)[\s\S]*compileSdk\s*\{[\s\S]*release\(\s*37\s*\)[\s\S]*minorApiLevel\s*=\s*2/);
    expect(gradle).toMatch(/else\s*\{[\s\S]*compileSdkVersion\s+37/);
    expect(gradle).toContain('com.android.Version.ANDROID_GRADLE_PLUGIN_VERSION');
    expect(gradle).toContain('GradleException');
    expect(gradle).toContain('AGP 9.4.0 以上');
    const checkAt = gradle.indexOf('ANDROID_GRADLE_PLUGIN_VERSION');
    const compileAt = gradle.search(/compileSdk\s*\{/);
    const throwAt = gradle.indexOf('throw new GradleException');
    expect(checkAt).toBeGreaterThanOrEqual(0);
    expect(compileAt).toBeGreaterThan(checkAt);
    expect(throwAt).toBeGreaterThan(compileAt);
    expect(gradle).toMatch(/if\s*\(\s*feedpulseAgpOk\s*\)[\s\S]*compileSdk\s*\{[\s\S]*else[\s\S]*compileSdkVersion\s+37/);
  });

  test('README の必須要件と android/build.gradle の要件が一致する', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const gradle = readFileSync(join(ROOT, 'android/build.gradle'), 'utf8');
    const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');

    expect(gradle).toMatch(/release\(\s*37\s*\)/);
    expect(gradle).toMatch(/minorApiLevel\s*=\s*2/);
    expect(gradle).toContain('9.4.0');

    expect(readme).toContain('必須要件');
    expect(readme).toContain('AGP 9.4.0 以上');
    expect(readme).toContain('Gradle 9.6.0 以上');
    expect(readme).toContain('Kotlin 2.5.0');
    expect(readme).toContain('compileSdk 37.2');
    expect(readme).toContain('minorApiLevel = 2');
    expect(readme).toMatch(/RN 0\.88\s*\/\s*0\.89/);
    expect(readme).toMatch(/既定のままでは/);

    expect(changelog).toMatch(/破壊的変更/);
    expect(changelog).toContain('AGP 9.4.0');
    expect(changelog).toContain('compileSdk 37.2');
    expect(changelog).toContain('Gradle 9.6.0');
  });
});
