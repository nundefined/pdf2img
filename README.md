# pdf2img

PDF 파일의 각 페이지를 이미지 파일로 변환하는 TypeScript 기반 CLI입니다.

- 렌더링 엔진: `pdfjs-dist` + `@napi-rs/canvas`
- 출력 포맷: `png`, `jpeg`, `webp`
- 페이지 범위 지정, DPI/품질 설정, JSON 결과 출력 지원

## Requirements

- Node.js `>= 20`
- npm

## Run From Source

현재 npm 레지스트리 설치 방식은 지원하지 않습니다.
아래 방식으로 저장소를 클론한 뒤 로컬에서 실행하세요.

```bash
git clone git@github.com:nundefined/pdf2img.git
cd pdf2img
npm ci
npm run build
node dist/index.js --help
```

## Usage

```bash
node dist/index.js [options] <input.pdf>
```

### Options

| Option | Description | Default |
| --- | --- | --- |
| `--out-dir <path>` | 출력 디렉터리 | `./<input-name>` |
| `--format <png\|jpeg\|webp>` | 출력 포맷 | `png` |
| `--dpi <number>` | 렌더링 DPI | `150` |
| `--quality <1-100>` | `jpeg/webp` 품질 | `85` |
| `--pages <spec>` | 페이지 범위 (`"1-3,5,8"`) | 전체 페이지 |
| `--prefix <name>` | 출력 파일 접두사 | `page` |
| `--concurrency <number>` | 동시 처리 페이지 수 | `2` |
| `--password <string>` | 암호화 PDF 비밀번호 | 없음 |
| `--overwrite` | 기존 파일 덮어쓰기 | `false` |
| `--json` | 결과를 JSON으로 출력 | `false` |

## Examples

### 전체 페이지 PNG 변환

```bash
node dist/index.js ./docs/input.pdf
```

### 특정 페이지 + JPEG + 품질 설정

```bash
node dist/index.js ./docs/input.pdf --pages "1-3,7" --format jpeg --quality 70
```

### 출력 디렉터리/파일명 지정

```bash
node dist/index.js ./docs/input.pdf --out-dir ./out/images --prefix report
```

### JSON 결과 받기

```bash
node dist/index.js ./docs/input.pdf --json
```

예시 응답:

```json
{
  "pageCount": 3,
  "writtenFiles": [
    { "page": 1, "path": "/abs/path/page-001.png" },
    { "page": 2, "path": "/abs/path/page-002.png" },
    { "page": 3, "path": "/abs/path/page-003.png" }
  ],
  "failedPages": [],
  "durationMs": 187
}
```

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | 성공 |
| `2` | 사용자 입력 오류 (옵션/페이지 범위 등) |
| `3` | PDF 열기/복호화 실패 |
| `4` | 렌더링 실패 |
| `5` | 파일 쓰기 실패 |

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
```

빌드 후 CLI 직접 실행:

```bash
node dist/index.js --help
```

## Notes

- 일부 특수 PDF에서 렌더링 호환성 문제가 생길 수 있습니다.
- 그런 경우 Poppler 기반 도구(`pdftoppm`, `pdftocairo`)를 대안으로 고려할 수 있습니다.
