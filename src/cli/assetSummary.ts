import { scanInlineImages } from "../core/assets/inlineImages.js";
import type { LoadedCardResult } from "../core/card/loadCard.js";

/** info 和 validate 使用同一统计口径，仓库在回填图片后统计。 */
export function printAssetSummary({ card, png, inlineImages }: Pick<LoadedCardResult, "card" | "png" | "inlineImages">): void {
  const scan = inlineImages ?? scanInlineImages(card);
  const byMime = new Map<string, number>();
  for (const { mime, references } of scan.images) {
    byMime.set(mime, (byMime.get(mime) ?? 0) + references.length);
  }
  console.log(`- 标准资源数 (data.assets): ${card.data.assets?.length ?? 0}`);
  console.log(`- 内嵌图片: ${scan.count} 处引用，去重后 ${scan.images.length} 张`);
  for (const [mime, count] of byMime) console.log(`  - ${mime}: ${count}`);
  console.log(`- 解码后总大小: ${scan.decodedBytes} 字节，去重后 ${scan.uniqueBytes} 字节`);
  for (const warning of scan.warnings) console.warn(`⚠️ ${warning}`);

  if (!png) return;
  console.log("- PNG 元数据块 (tEXt 数据区):");
  for (const { keyword, size, encodedSize, decodedSize } of png.chunks) {
    console.log(`  - ${keyword}: ${size} 字节（Base64 ${encodedSize} 字节，解码后 ${decodedSize} 字节）`);
  }
  const comparison = png.consistent === null ? "仅有一种块，无法比较"
    : png.consistent ? "一致" : "不一致，优先读取 ccv3";
  console.log(`- chara 与 ccv3 内容: ${comparison}`);
}
