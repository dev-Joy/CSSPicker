# 한국어 스타일 요청 코퍼스

- Intent: [INT-20261225-011028](intent.md)
- 측정일: 2026-12-25. 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다.

## 1차 177문장과 기대값

- 형식은 `문장 => 기대 CSS`이다. `*`는 값 무관, 빈 값은 적용 0건이 정답이다. `|`는 선언 구분, `#`로 시작하는 줄은 분야 이름이다.
- 원문에서 두 줄의 기대값을 고쳤다. INT-20261225-011027의 결정(색만 말하면 색만 바꾼다)과 모순되기 때문이다.
  - `테두리 빨간색`: `border=red` → `border-color=red`
  - `테두리 빨간색으로 해줘`: `border=1px solid red` → `border-color=red`
- 기대값은 초안이다. 다음은 spec에서 확정한다.
  - 뜻이 여럿이라 실패가 정답이 될 수 있는 문장: `글자 더 크게`, `버튼 크게`, `여백 넓게`, `빨강`, `그림자 넣어줘` 등
  - 두 값만 있는 테두리: `외곽선 1px 회색 => border=1px gray`는 모양이 빠져 테두리가 보이지 않는 값이다.
  - 범위 밖인 오타 문장: `글짜색 파란색`, `배경섹 빨강`, `글자색 파란섹`

```text
#색상
글자색 파란색 => color=blue
글자색을 빨간색으로 바꿔줘 => color=red
글씨 색깔 파란색으로 => color=blue
글자 색깔을 빨강으로 => color=red
글자는 흰색으로 해주세요 => color=white
글씨는 검정색 => color=black
폰트 컬러 회색 => color=gray
글자를 하얗게 => color=white
글자 빨갛게 해줘 => color=red
텍스트 노란색 => color=yellow
파란 글자 => color=blue
파란색 글씨로 해줘 => color=blue
글자색 #ff0000 => color=#ff0000
글자색 진한 파란색 => color=darkblue
글자색을 연한 회색으로 => color=lightgray
글자색 파란색이면 좋겠어 => color=blue
글자색 파란색으로 부탁해 => color=blue
글자색 파란색으로 변경해줄래? => color=blue
글자색 좀 파란색으로 해줘 => color=blue
글자색 파란색으로 해주실래요 => color=blue
#배경
배경색 초록색 => background-color=green
배경을 노란색으로 해줘 => background-color=yellow
배경은 연두색 => background-color=limegreen
배경 하늘색으로 칠해줘 => background-color=skyblue
바탕색 회색 => background-color=gray
바탕을 검은색으로 => background-color=black
버튼을 초록색으로 => background-color=green
버튼 색깔 초록색 => background-color=green
버튼 배경색 주황색으로 => background-color=orange
초록색 버튼으로 바꿔줘 => background-color=green
초록 배경 => background-color=green
배경 투명하게 => background-color=transparent
배경색 없애줘 => background-color=transparent
배경 파스텔톤 분홍 => background-color=pink
배경색 rgb(255, 0, 0) => background-color=rgb(255, 0, 0)
카드 배경 흰색 => background-color=white
#글자크기
글자 크게 => font-size=1.25em
글자 좀 크게 => font-size=1.25em
글자 더 크게 => font-size=1.25em
글자를 크게 해줘 => font-size=1.25em
글씨 크게 키워줘 => font-size=1.25em
글자 키워줘 => font-size=1.25em
글자 크기 키워줘 => font-size=1.25em
글씨 작게 => font-size=0.875em
글자 크기 줄여줘 => font-size=0.875em
글자크기 20px => font-size=20px
글자 크기 20 => font-size=20px
글자 크기를 20픽셀로 => font-size=20px
글자 20px로 => font-size=20px
글자 크기 16px에서 20px로 => font-size=20px
글자 두배로 크게 => font-size=2em
글자 크기 1.5배 => font-size=1.5em
폰트 사이즈 18px => font-size=18px
글자 엄청 크게 => font-size=1.25em
큰 글씨로 => font-size=1.25em
#굵기
글자 굵게 => font-weight=bold
굵게 해줘 => font-weight=bold
글씨 두껍게 => font-weight=bold
글자 진하게 => font-weight=bold
볼드체로 => font-weight=bold
볼드 처리 => font-weight=bold
글자 얇게 => font-weight=lighter
글자굵기 700 => font-weight=700
글자 굵기 굵게 => font-weight=bold
#정렬
글자 가운데 정렬 => text-align=center
가운데 정렬 => text-align=center
텍스트 정렬 가운데 => text-align=center
글자 왼쪽 정렬 => text-align=left
왼쪽 정렬해줘 => text-align=left
오른쪽으로 정렬 => text-align=right
글자 중앙으로 => text-align=center
글자정렬 오른쪽으로 => text-align=right
#모서리
둥글게 => border-radius=8px
모서리 둥글게 => border-radius=8px
모서리를 둥글게 해줘 => border-radius=8px
버튼 둥글게 => border-radius=8px
버튼 모서리 둥글게 => border-radius=8px
모서리 10px => border-radius=10px
모서리 더 둥글게 => border-radius=8px
모서리 완전 둥글게 => border-radius=9999px
모서리 각지게 => border-radius=0px
모서리 뾰족하게 => border-radius=0px
동그랗게 => border-radius=9999px
원형으로 => border-radius=50%
알약 모양으로 => border-radius=9999px
#테두리
테두리 1px 실선 검정 => border=1px solid black
테두리 빨간색 => border-color=red
테두리 빨간색으로 해줘 => border-color=red
테두리색 파란색 => border-color=blue
테두리 없애줘 => border=none
테두리 없음 => border=none
테두리 제거 => border=none
테두리 두껍게 => border-width=thick
테두리 굵게 => border-width=thick
테두리 점선으로 => border-style=dotted
테두리 넣어줘 => border=1px solid
테두리 두께 2px => border-width=2px
외곽선 1px 회색 => border=1px gray
파란 테두리 => border-color=blue
#여백·크기
안쪽 여백 10px => padding=10px
패딩 10px 20px => padding=10px 20px
패딩 넓게 => padding=*
여백 넓게 => padding=*
여백 20px => padding=20px
바깥 여백 10px => margin=10px
마진 0 => margin=0px
위쪽 여백 10px => margin-top=10px
위아래 여백 10px => padding=10px 0
너비 200px => width=200px
가로 200px => width=200px
가로 200 세로 100 => width=200px|height=100px
폭 50% => width=50%
너비 꽉 차게 => width=100%
가로 길게 => width=*
높이 50px로 해줘 => height=50px
버튼 크게 => width=*
버튼 크기 키워줘 => width=*
버튼 작게 => width=*
#효과·표시
그림자 넣어줘 => box-shadow=*
그림자 없애줘 => box-shadow=none
그림자 0 2px 4px 회색 => box-shadow=0px 2px 4px gray
그림자 연하게 => box-shadow=*
투명도 50% => opacity=50%
투명도 0.5 => opacity=0.5
반투명하게 => opacity=0.5
흐리게 => opacity=*
숨겨줘 => display=none
안 보이게 해줘 => display=none
보이지 않게 => display=none
숨기지 마 => 
보이게 해줘 => display=block
#부정·취소
글자색 파란색 말고 빨간색 => color=red
배경색은 그대로 두고 글자색만 빨간색 => color=red
글자 크게 하지 말고 굵게 => font-weight=bold
원래대로 => 
#여러개 쉼표
글자색 흰색, 배경색 파란색 => color=white|background-color=blue
글자색 흰색, 배경색 파란색, 글자 크게, 굵게, 둥글게 => color=white|background-color=blue|font-size=1.25em|font-weight=bold|border-radius=8px
배경 검정, 글자 흰색, 패딩 10px => background-color=black|color=white|padding=10px
글자 크게, 가운데 정렬, 파란색 => font-size=1.25em|text-align=center|color=blue
배경 노란색/글자 검정 => background-color=yellow|color=black
1. 글자색 빨강 2. 배경 흰색 => color=red|background-color=white
#여러개 이어쓰기
글자색은 파랗고 버튼색 초록색이고 => color=blue|background-color=green
글자색은 흰색이고 배경은 검정색으로 => color=white|background-color=black
글자 크게하고 색은 파란색 => font-size=1.25em|color=blue
글자를 크게 하고 굵게 해줘 => font-size=1.25em|font-weight=bold
글자색 빨간색으로 하고 배경색 노란색으로 해줘 => color=red|background-color=yellow
글자색 빨간색 배경색 노란색 => color=red|background-color=yellow
배경은 파란색 글자는 흰색 => background-color=blue|color=white
글자 크고 굵게 => font-size=1.25em|font-weight=bold
글자색 빨간색으로 바꾸고 모서리 둥글게 => color=red|border-radius=8px
배경색이랑 테두리색 둘 다 파란색 => background-color=blue|border-color=blue
글자 크기 20px 굵게 파란색으로 => font-size=20px|font-weight=bold|color=blue
버튼 초록색에 글자는 흰색 => background-color=green|color=white
글자 크게해주고 색깔은 빨강 => font-size=1.25em|color=red
왼쪽으로 이동하고 글자색 파란색 => color=blue
#오타·붙여쓰기·구어체
글자색파란색 => color=blue
글자색빨강배경색노랑 => color=red|background-color=yellow
글짜색 파란색 => color=blue
배경섹 빨강 => background-color=red
글자색 파란섹 => color=blue
빨강 => color=*
파란색으로 해줘 => color=*
색 바꿔줘 파란색 => color=blue
글자 빨간색ㅋㅋ => color=red
글자색 파란색!! => color=blue
글자색: 파란색 => color=blue
글자색=파란색 => color=blue
글자색 → 파란색 => color=blue
글자색 "파란색" => color=blue
이거 글자색 파란색으로 해줘 => color=blue
저기 버튼 글자 좀 빨간색으로 => color=red
여기 배경 노란색으로 해줘 => background-color=yellow
버튼 글자색 흰색 => color=white
버튼 글자 크게 => font-size=1.25em
color: red => color=red
color: red; => color=red
font-size: 20px => font-size=20px
```

## 그룹 B 범위 밖 문장

- 기대값이 없다. 배치는 INT-20261225-011031, 줄간격·자간·밑줄·그라데이션은 INT-20261225-011032, 호버·모바일·고정은 INT-20261225-011034에서 다룬다. 나머지는 에이전트나 AI 미리보기 몫이다.

```text
왼쪽으로 이동
오른쪽으로 10px 옮겨줘
가운데로 보내줘
화면 중앙에 배치
3×3배열
3*3 배열로 해줘
한 줄에 3개씩
세로로 정렬해줘
가로로 나란히
간격 10px
줄간격 넓게
자간 좁게
밑줄 그어줘
기울임체로
그라데이션 배경
마우스 올리면 빨간색
클릭하면 파란색
45도 회전
맨 위로 올려줘
고정시켜줘
가독성 좋게
예쁘게 해줘
세련되게
네이버처럼
모바일에서 작게
```

## 추가 66문장과 현재 출력

- 형식은 `문장 | 적용된 선언 | 실패 [이유]`이다. 기대값 없이 현재 출력만 기록했다. 마지막 줄은 선언이 1개 이상 나온 문장 수 / 전체 문장 수이다.

```text
글자색 파란색으로 될까요? | - | 글자색 파란색으로 될까요? [unresolved-value]
글자색 파란색으로 할 수 있어? | - | 글자색 파란색으로 할 수 있어? [unresolved-value]
글자가 너무 작아요 | - | 글자가 너무 작아요 [unresolved-value]
글자가 잘 안 보여요 | - | 글자가 잘 안 보여요 [unresolved-value]
버튼이 너무 커 | - | 버튼이 너무 커 [unresolved-value]
글씨가 너무 흐려 | - | 글씨가 너무 흐려 [unresolved-value]
배경이 너무 어두워요 | - | 배경이 너무 어두워요 [unresolved-value]
글자색 빨간색으로 하지 마 | - | 글자색 빨간색으로 하지 마 [unresolved-value]
글자색은 바꾸지 말고 배경만 노란색 | - | 글자색은 바꾸지 말고 배경만 노란색 [unresolved-value]
글자 굵게 하지 마 | - | 글자 굵게 하지 마 [unresolved-value]
테두리 빼줘 | - | 테두리 빼줘 [unresolved-value]
테두리는 빼고 배경은 회색 | - | 테두리는 빼고 배경은 회색 [unresolved-value]
그림자 빼고 모서리 둥글게 | - | 그림자 빼고 모서리 둥글게 [unresolved-value]
bg 블랙 | - | bg 블랙 [unsupported-property]
background 검정 | - | background 검정 [unsupported-property]
font-size 20 | font-size: 20px | 
폰트 20 | - | 폰트 20 [unresolved-value]
글자 스무픽셀 | - | 글자 스무픽셀 [unresolved-value]
글자 크기 이십 | - | 글자 크기 이십 [unresolved-value]
글자 20포인트 | - | 글자 20포인트 [unresolved-value]
글자 20pt | - | 글자 20pt [unresolved-value]
배경색 ff0000 | - | 배경색 ff0000 [unresolved-value]
배경색 #fff로 | background-color: #fff | 
배경색 #FFF | background-color: #fff | 
배경 화이트에 글자 블랙 | - | 배경 화이트에 글자 블랙 [unresolved-value]
글자 화이트로 | color: white | 
글자색 청록 | color: teal | 
글자색 네이비 | color: navy | 
글자색 카카오 노란색 | - | 글자색 카카오 노란색 [unresolved-value]
글자색 쨍한 빨강 | - | 글자색 쨍한 빨강 [unresolved-value]
글자색 형광 연두 | - | 글자색 형광 연두 [unresolved-value]
글자색 군청색 | - | 글자색 군청색 [unresolved-value]
글자색 아이보리 | - | 글자색 아이보리 [unresolved-value]
글자색 다크그레이 | - | 글자색 다크그레이 [unresolved-value]
글자색 진회색 | - | 글자색 진회색 [unresolved-value]
글자색 연회색 | - | 글자색 연회색 [unresolved-value]
배경 연한 파랑 | - | 배경 연한 파랑 [relative-or-ambiguous]
글자 조금 크게 | - | 글자 조금 크게 [relative-or-ambiguous]
글자 한 단계 크게 | - | 글자 한 단계 크게 [unresolved-value]
글자 2px 크게 | font-size: 1.25em | 
패딩 5px 늘려줘 | - | 패딩 5px 늘려줘 [unresolved-value]
패딩 줄여줘 | - | 패딩 줄여줘 [unresolved-value]
투명도 50 | - | 투명도 50 [invalid-value/전달안함]
투명도 절반 | - | 투명도 절반 [unresolved-value]
모서리 살짝 둥글게 | - | 모서리 살짝 둥글게 [unresolved-value]
너비 반으로 | - | 너비 반으로 [unresolved-value]
높이 자동 | - | 높이 자동 [unresolved-value]
글자색 흰색으로 해주시고 배경은 검정으로 해주세요 | - | 글자색 흰색으로 해주시고 배경은 검정으로 해주세요 [unresolved-value]
글자는 흰색, 배경은 검정, 테두리는 없게 | color: white; background-color: black | 테두리는 없게 [unresolved-value]
글자 흰색으로 하는데 배경은 파랑 | - | 글자 흰색으로 하는데 배경은 파랑 [unresolved-value]
글자색 빨강 그리고 배경색 노랑 | color: red; background-color: yellow | 
글자색 빨강 + 배경색 노랑 | - | 글자색 빨강 + 배경색 노랑 [unresolved-value]
글자색 빨강 & 굵게 | - | 글자색 빨강 & 굵게 [unresolved-value]
글자색 빨강, 글자색 파랑 | color: blue | 
글자색 빨강. 배경색 노랑. | color: red; background-color: yellow | 
글자색: 빨강, 배경색: 노랑 | color: red; background-color: yellow | 
글자색을파란색으로바꿔줘 | - | 글자색을파란색으로바꿔줘 [unresolved-value]
글 자 색 파란색 | - | 글 자 색 파란색 [unresolved-value]
글자색 파란색으로 바꿔주세용 | - | 글자색 파란색으로 바꿔주세용 [unresolved-value]
글자색 파란색으로 바꿔주라 | - | 글자색 파란색으로 바꿔주라 [unresolved-value]
글자색 파란색 ㄱㄱ | - | 글자색 파란색 ㄱㄱ [unresolved-value]
글자색 파란색 부탁드립니다 | - | 글자색 파란색 부탁드립니다 [unresolved-value]
글자색 파란색으로 변경 부탁드려요 | - | 글자색 파란색으로 변경 부탁드려요 [unresolved-value]
글자색 파란색으로 수정해주세요 | - | 글자색 파란색으로 수정해주세요 [unresolved-value]
글자색 파란색으로 만들어줘 | - | 글자색 파란색으로 만들어줘 [unresolved-value]
글자색 파란색으로 해 | - | 글자색 파란색으로 해 [unresolved-value]
12 / 66
```
