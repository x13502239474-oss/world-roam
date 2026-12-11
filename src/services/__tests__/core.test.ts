import { describe, expect, it, vi } from 'vitest';
import { CURATED_PLACES, DATASET_META } from '../../data/places';
import { getDailyRecommendations } from '../dailyRecommendations';
import { pickRandomPlace } from '../randomExplore';
import {
  canRequestNominatimNow,
  resetNominatimRateLimitForTest,
  searchCuratedPlaces,
  searchNominatimGlobal,
} from '../searchService';
import { buildStreetViewRouteUrl, parseStreetViewQuery, placeToTarget } from '../shareService';
import { buildEmbedStreetViewUrl, buildExternalStreetViewUrl } from '../streetViewUrl';

describe('精选全球地点库契约', () => {
  it('包含约 200 个真实地点且无虚假拍摄日期', () => {
    expect(DATASET_META.totalCount).toBeGreaterThanOrEqual(195);
    for (const p of CURATED_PLACES) {
      if (p.verificationStatus === 'pending') {
        expect(p.captureDate).toBeNull();
        expect(p.lastVerifiedAt).toBeNull();
      }
      expect(p.lat).toBeGreaterThanOrEqual(-85);
      expect(p.lat).toBeLessThanOrEqual(85);
      expect(p.lng).toBeGreaterThanOrEqual(-180);
      expect(p.lng).toBeLessThanOrEqual(180);
    }
  });
});

describe('全球本地搜索与 Nominatim 合规节流', () => {
  it('准确命中核心中英文城市与地标关键词', () => {
    const queries = ['日本', '东京', '东京涩谷', '美国纽约', '法国巴黎', '新加坡滨海湾', '瑞士劳特布龙嫩'];
    for (const q of queries) {
      const results = searchCuratedPlaces(q);
      expect(results.length).toBeGreaterThan(0);
    }
    expect(searchCuratedPlaces('东京涩谷')[0].id).toBe('jp-tokyo-shibuya-crossing');
    expect(searchCuratedPlaces('瑞士劳特布龙嫩')[0].id).toBe('ch-lauterbrunnen-valley');
  });

  it('严格执行 Nominatim >= 1200ms 节流间隔防止高频请求', async () => {
    resetNominatimRateLimitForTest();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 12345,
          lat: '35.6895',
          lon: '139.6917',
          display_name: '新宿区, 东京都, 日本',
          name: '新宿区',
          type: 'administrative',
          address: { country: '日本', city: '东京' },
        },
      ],
    });

    const first = await searchNominatimGlobal('新宿都厅', mockFetch as unknown as typeof fetch);
    expect(first.status).toBe('ok');
    expect(canRequestNominatimNow(Date.now())).toBe(false);

    const secondImmediate = await searchNominatimGlobal('原宿站', mockFetch as unknown as typeof fetch);
    expect(secondImmediate.status).toBe('rate-limited');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('每日推荐与随机探索', () => {
  it('每日推荐同日确定、隔日轮换并保持多洲多样性', () => {
    const day1 = getDailyRecommendations('2026-12-11', 6);
    const day1Repeat = getDailyRecommendations('2026-12-11', 6);
    const day2 = getDailyRecommendations('2026-12-12', 6);

    expect(day1).toHaveLength(6);
    expect(day1.map((p) => p.id)).toEqual(day1Repeat.map((p) => p.id));
    expect(day1.map((p) => p.id)).not.toEqual(day2.map((p) => p.id));
    expect(new Set(day1.map((p) => p.continent)).size).toBeGreaterThanOrEqual(4);
  });

  it('支持全球/大洲/国家/类型随机及防重复放宽', () => {
    const asiaPick = pickRandomPlace({ mode: 'continent', continent: 'asia' }, { rng: () => 0 });
    expect(asiaPick.place?.continent).toBe('asia');

    const sgPick = pickRandomPlace({ mode: 'country', countryCode: 'SG' }, { rng: () => 0 });
    expect(sgPick.place?.countryCode).toBe('SG');

    const coastalPick = pickRandomPlace({ mode: 'category', category: 'coastal-view' }, { rng: () => 0 });
    expect(coastalPick.place?.category).toBe('coastal-view');

    // 当该国全部地点都在历史记录里时，优雅放宽防重复但不返回错误
    const sgIds = CURATED_PLACES.filter((p) => p.countryCode === 'SG').map((p) => p.id);
    const relaxed = pickRandomPlace(
      { mode: 'country', countryCode: 'SG' },
      { recentPlaceIds: sgIds, excludePlaceId: sgIds[0], rng: () => 0 }
    );
    expect(relaxed.place).not.toBeNull();
    expect(relaxed.relaxedHistory).toBe(true);
    expect(relaxed.place?.id).not.toBe(sgIds[0]);
  });
});

describe('分享链接编码与视角参数恢复', () => {
  it('精确还原坐标、方向、俯仰角和视野范围', () => {
    const sample = CURATED_PLACES[0];
    const customTarget = placeToTarget(sample, { heading: 218, pitch: 12, fov: 65 });
    const route = buildStreetViewRouteUrl(customTarget);
    const queryString = route.split('?')[1];

    const restored = parseStreetViewQuery(queryString);
    expect(restored).not.toBeNull();
    expect(restored?.placeId).toBe(sample.id);
    expect(restored?.heading).toBe(218);
    expect(restored?.pitch).toBe(12);
    expect(restored?.fov).toBe(65);
  });

  it('生成合规 Google Maps Embed 与免密钥 URLs 链接', () => {
    const target = placeToTarget(CURATED_PLACES[0], { heading: 45, pitch: 5, fov: 85 });
    const embed = buildEmbedStreetViewUrl(target, 'TEST_KEY');
    expect(embed).toContain('https://www.google.com/maps/embed/v1/streetview?');
    expect(embed).toContain('heading=45');
    expect(embed).toContain('pitch=5');
    expect(embed).toContain('fov=85');
    expect(embed).toContain('language=zh-CN');

    const ext = buildExternalStreetViewUrl(target);
    expect(ext).toContain('https://www.google.com/maps/@?api=1&map_action=pano');
    expect(ext).toContain('viewpoint=');
  });
});
