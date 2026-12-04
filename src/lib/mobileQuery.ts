/** Giao diện điện thoại = KHÔNG phải bản máy tính. Cùng điều kiện với breakpoint md trong tailwind.config.ts:
 *  điện thoại bật "Trang cho máy tính" (cửa sổ ~980px nhưng màn hình vật lý ~400px) vẫn là giao diện điện thoại. */
export const BELOW_MD_MQ = 'not all and (min-width: 768px) and (min-device-width: 601px)'
