declare module "*.svg" {
  import type { FC, SVGProps } from "react";

  const SvgIcon: FC<SVGProps<SVGSVGElement>>;
  export default SvgIcon;
}
