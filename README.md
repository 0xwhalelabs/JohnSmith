# John SmithEX Prototype

네오-퓨처리즘 스타일의 단일 페이지 프로토타입입니다.

## 실행

```bash
python3 -m http.server 4173
```

브라우저에서 `http://localhost:4173` 접속.

## 포함 기능

- Bet / Leaderboard / Profile 탭
- 자산 선택, 기간 선택(7/30/90일), 베팅 입력
- 최소/최대 베팅, 일일 한도, 3초 쿨다운
- 과거 구간 기반 시뮬레이션 정산 + 결과 카드
- 기본 Fairness 로그(clientSeed + nonce)
- 프로필 통계/히스토리, 리더보드 하이라이트
