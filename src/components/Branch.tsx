// The bougainvillea branch from the prototype header (#rama), drawn with react-native-svg.
import Svg, { Circle, Defs, G, Path, Symbol as SvgSymbol, Use } from 'react-native-svg';
import { color } from '@/theme';

export const BRANCH_RATIO = 190 / 280;

export function BranchDefs() {
  return (
    <Defs>
      <G id="pet">
        <Path d="M0 4C-30-6-30-36 0-48C30-36 30-6 0 4Z" fill={color.petal1} />
        <Path d="M0 4C30-6 30-36 0-48Z" fill={color.petal2} />
        <Path d="M0 0V-38M0-14L-10-24M0-14L10-24" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.2} fill="none" />
      </G>
      <SvgSymbol id="flor" viewBox="-50 -50 100 100">
        <Use href="#pet" />
        <Use href="#pet" transform="rotate(120)" />
        <Use href="#pet" transform="rotate(240)" />
        <Circle r={6} fill="#fff4d8" />
        <Circle r={2.6} fill="#e9b949" />
      </SvgSymbol>
      <SvgSymbol id="hoja" viewBox="0 0 60 30">
        <Path d="M0 15C14-4 42-4 60 15C42 34 14 34 0 15Z" fill={color.leaf} />
        <Path d="M0 15C14 34 42 34 60 15Z" fill="#000" opacity={0.14} />
      </SvgSymbol>
    </Defs>
  );
}

export function Branch({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * BRANCH_RATIO} viewBox="90 0 280 190" style={{ overflow: 'visible' }}>
      <BranchDefs />
      <Path
        d="M370 14C300 26 236 44 176 92C150 112 122 122 92 122M262 44C250 84 262 118 290 150"
        fill="none"
        stroke={color.leaf}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Use href="#hoja" x={196} y={14} width={66} height={33} transform="rotate(-20 229 30)" />
      <Use href="#hoja" x={118} y={62} width={58} height={29} transform="rotate(24 147 76)" />
      <Use href="#hoja" x={200} y={92} width={60} height={30} transform="rotate(48 230 107)" />
      <Use href="#flor" x={284} y={-14} width={104} height={104} />
      <Use href="#flor" x={216} y={32} width={92} height={92} transform="rotate(40 262 78)" />
      <Use href="#flor" x={298} y={66} width={80} height={80} transform="rotate(75 338 106)" />
      <Use href="#flor" x={150} y={50} width={74} height={74} transform="rotate(20 187 87)" />
      <Use href="#flor" x={256} y={124} width={58} height={58} />
    </Svg>
  );
}
