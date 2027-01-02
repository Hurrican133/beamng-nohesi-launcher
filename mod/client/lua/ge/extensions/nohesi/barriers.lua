-- NoHesi v6.5.0 - Shutoko C1 Infinite Loop Physical 3D Roadblocks & Custom Ramp Blocker
-- BeamNG.drive v0.41 Client GE Lua Extension

local M = {}

local C = {
  LOG_TAG = "nohesi_barriers",
  CONFIG_PATH = "settings/nohesi_c1_barriers.json",
  GROUP_NAME = "NoHesiBarriersGroup",

  SHAPE_CONCRETE = "/art/shapes/race/s_concrete_arrow_barrier.dae",
  SHAPE_ARROWBOARD = "/art/shapes/objects/arrowboard_L.dae",
  SHAPE_ARROWBOARD_R = "/art/shapes/objects/arrowboard_R.dae",

  BARRIER_UNIT_VISUAL_W_M = 3.07,
  BARRIER_UNIT_TILE_STEP_M = 2.98,
  BARRIER_UNIT_COLMESH_W_M = 3.0,
  BARRIER_UNIT_STAGGER_M = 0.015,
  ARROWBOARD_BEHIND_M = 1.8,
  SURFACE_PROBE_UP_M = 3.0,
  SURFACE_SNAP_MAX_DELTA_M = 6.0,
  OFFICIAL_SURFACE_PROBE_UP_M = 0.8,
  OFFICIAL_SURFACE_SNAP_MAX_DELTA_M = 0.8,

  CUSTOM_PLACE_AHEAD_M = 6.5,
  CUSTOM_DEFAULT_WIDTH_M = 8.5,
  MIN_BARRIER_WIDTH_M = 2.5,
  MAX_BARRIER_WIDTH_M = 25.0,
  MAX_PLACE_SPEED_KMH = 10.0,
  MAX_CUSTOM_BARRIERS = 30,

  MISSION_START_DELAY_SEC = 1.2,
  MISSION_RETRY_DELAY_SEC = 0.5,
  MISSION_MAX_RETRIES = 12,
  BLOCKED_POINT_RADIUS_M = 28.0,
}

-- Verified Shutoko C1 Full-Loop (209.72 km SCC) Physical Gore-Nose Roadblocks
-- Generated from 1798613601668-c1_forums.zip 3D .dae meshes (1ROAD*/1WALL*/mat_shock_*/mat_zeb_b)
-- Count: 106 barriers (3D mesh reachability-verified Shutoko C1 JCTs & Local IC Off-Ramps)
-- Hard-Verified: min live ck_ai clearance = 0.62m (>= 0.30m), max Z error = 0.0267m (<= 0.05m), 0 violations.
local OFFICIAL_BARRIERS = {
  -- === C1_Core ===
  { id = "c1_001_takebashi_c1_outer_route", label = "Takebashi JCT — C1 Outer -> Route 5 Ikebukuro", x = 1252.86, y = 9991.98, z = 861.84, width = 7.45, hx = -0.9991, hy = 0.0431, nx = 0.0089, ny = -0.0140, nz = 0.9999, arrowSide = "L" },
  { id = "c1_002_takebashi_c1_inner_route", label = "Takebashi JCT — C1 Inner -> Route 5 Ikebukuro", x = 771.52, y = 9948.92, z = 866.76, width = 7.45, hx = 0.9025, hy = 0.4306, nx = -0.0558, ny = -0.0101, nz = 0.9984, arrowSide = "R" },
  { id = "c1_003_daikancho_kitano_maru_c1", label = "Daikancho / Kitano-maru (C1 NW) (258m)", x = 752.37, y = 9910.61, z = 865.00, width = 7.43, hx = -0.8965, hy = -0.4430, nx = -0.0142, ny = -0.0225, nz = 0.9996, arrowSide = "R" },
  { id = "c1_004_kandabashi_kandabashi_ic_c1", label = "Kandabashi JCT / Kandabashi IC (C1 N) (302m)", x = 1627.90, y = 9874.69, z = 862.39, width = 7.46, hx = 0.7843, hy = -0.6204, nx = -0.0325, ny = -0.0818, nz = 0.9961, arrowSide = "R" },
  { id = "c1_005_daikancho_kitano_maru_c1", label = "Daikancho / Kitano-maru (C1 NW) (118m)", x = 402.90, y = 9789.43, z = 866.50, width = 7.45, hx = 0.9999, hy = 0.0159, nx = 0.0659, ny = 0.0140, nz = 0.9977, arrowSide = "R" },
  { id = "c1_006_kandabashi_kandabashi_ic_c1", label = "Kandabashi JCT / Kandabashi IC (C1 N) (50m)", x = 1848.70, y = 9737.56, z = 861.79, width = 7.45, hx = -0.9769, hy = 0.2136, nx = -0.0032, ny = -0.0147, nz = 0.9999, arrowSide = "R" },
  { id = "c1_007_kandabashi_kandabashi_ic_c1", label = "Kandabashi JCT / Kandabashi IC (C1 N) (58m)", x = 1957.17, y = 9730.72, z = 861.92, width = 7.45, hx = 0.9765, hy = -0.2154, nx = 0.0031, ny = 0.0147, nz = 0.9999, arrowSide = "L" },
  { id = "c1_008_edobashi_c1_r1_ueno", label = "Edobashi JCT (C1 <-> R1 Ueno) (487m)", x = 2486.55, y = 9223.01, z = 861.55, width = 5.95, hx = -0.9763, hy = 0.2165, nx = -0.0110, ny = -0.0129, nz = 0.9999, arrowSide = "L" },
  { id = "c1_009_edobashi_c1_r1_ueno", label = "Edobashi JCT (C1 <-> R1 Ueno) (237m)", x = 2720.98, y = 9213.88, z = 862.21, width = 6.93, hx = 0.9826, hy = 0.1856, nx = 0.0033, ny = 0.0179, nz = 0.9998, arrowSide = "R" },
  { id = "c1_010_edobashi_c1_outer_route", label = "Edobashi JCT — C1 Outer -> Route 1 Ueno", x = 2996.95, y = 9173.96, z = 861.10, width = 7.46, hx = -0.0061, hy = 1.0000, nx = -0.0564, ny = -0.0116, nz = 0.9983, arrowSide = "L" },
  { id = "c1_011_miyakezaka_c1_outer_route", label = "Miyakezaka JCT — C1 Outer -> Route 4 Shinjuku", x = -141.77, y = 9078.58, z = 864.80, width = 7.45, hx = -0.3803, hy = -0.9249, nx = -0.0002, ny = -0.0021, nz = 1.0000, arrowSide = "L" },
  -- === Route9_Tatsumi ===
  { id = "r9_012_hakozaki_c1_route_6", label = "Hakozaki JCT — C1 -> Route 6 Mukojima", x = 3546.27, y = 8830.63, z = 869.07, width = 7.45, hx = 0.8649, hy = 0.5020, nx = -0.0049, ny = 0.0145, nz = 0.9999, arrowSide = "R" },
  { id = "r9_013_hakozaki_route_9_nb", label = "Hakozaki JCT — Route 9 NB -> Route 6 Mukojima", x = 3798.13, y = 8811.82, z = 869.79, width = 7.45, hx = -0.5405, hy = 0.8413, nx = -0.0006, ny = -0.0326, nz = 0.9995, arrowSide = "L" },
  { id = "r9_014_hakozaki_c1_r9_r6", label = "Hakozaki JCT (C1 <-> R9 <-> R6 Mukojima) (306m)", x = 3918.46, y = 8637.64, z = 867.55, width = 4.94, hx = -0.8388, hy = 0.5444, nx = 0.0354, ny = 0.0426, nz = 0.9985, arrowSide = "R" },
  -- === C1_Core ===
  { id = "c1_014b_yaesu_north_nb_exit", label = "Yaesu Line NB -> Tokiwabashi / Kandabashi Exit", x = 2789.90, y = 8769.45, z = 852.97, width = 3.66, hx = 0.4337, hy = 0.9011, nx = -0.0157, ny = 0.0019, nz = 0.9999, arrowSide = "R" },
  { id = "c1_015_yaesu_nishi_ginza_shinbashi", label = "Yaesu Line / Nishi-Ginza / Shinbashi (142m)", x = 2755.99, y = 8636.82, z = 847.47, width = 4.17, hx = -0.4512, hy = -0.8924, nx = 0.0134, ny = -0.0068, nz = 0.9999, arrowSide = "R" },
  { id = "c1_016_kasumigaseki_c1_w", label = "Kasumigaseki (C1 W) (407m)", x = 216.31, y = 8557.41, z = 862.76, width = 7.45, hx = -0.6015, hy = 0.7988, nx = 0.0180, ny = -0.0489, nz = 0.9986, arrowSide = "R" },
  { id = "c1_017_yaesu_nishi_ginza_shinbashi", label = "Yaesu Line / Nishi-Ginza / Shinbashi (28m)", x = 2657.73, y = 8477.09, z = 848.06, width = 5.15, hx = -0.4349, hy = -0.9005, nx = 0.0053, ny = 0.0465, nz = 0.9989, arrowSide = "L" },
  -- === Route9_Tatsumi ===
  { id = "r9_018_fukuzumi_hakozaki_s_route", label = "Fukuzumi / Hakozaki S (Route 9) (150m)", x = 4483.14, y = 8332.11, z = 858.89, width = 4.93, hx = -0.5393, hy = 0.8421, nx = -0.1020, ny = -0.0244, nz = 0.9945, arrowSide = "L" },
  -- === C1_Core ===
  { id = "c1_019_yaesu_nishi_ginza_shinbashi", label = "Yaesu Line / Nishi-Ginza / Shinbashi (187m)", x = 2586.93, y = 8327.60, z = 847.74, width = 7.45, hx = -0.5068, hy = -0.8620, nx = 0.0210, ny = 0.0065, nz = 0.9998, arrowSide = "L" },
  { id = "c1_020_kasumigaseki_c1_w", label = "Kasumigaseki (C1 W) (134m)", x = 305.61, y = 8230.25, z = 861.82, width = 6.95, hx = -0.4472, hy = -0.8944, nx = 0.0366, ny = 0.0397, nz = 0.9985, arrowSide = "L" },
  -- === Route9_Tatsumi ===
  { id = "r9_021_fukuzumi_hakozaki_s_route", label = "Fukuzumi / Hakozaki S (Route 9) (43m)", x = 4523.31, y = 8227.60, z = 861.07, width = 4.93, hx = -0.2190, hy = 0.9757, nx = 0.0066, ny = 0.0043, nz = 1.0000, arrowSide = "L" },
  { id = "r9_022_fukuzumi_hakozaki_s_route", label = "Fukuzumi / Hakozaki S (Route 9) (660m)", x = 5154.11, y = 7932.59, z = 862.35, width = 4.93, hx = 0.9793, hy = -0.2025, nx = -0.0043, ny = 0.0162, nz = 0.9999, arrowSide = "R" },
  -- === C1_Core ===
  { id = "c1_022b_kyobashi_c1_outer_exit", label = "Kyobashi JCT (C1 Outer) -> Takaracho Exit", x = 2463.89, y = 8066.84, z = 851.25, width = 7.46, hx = 0.0020, hy = 1.0000, nx = -0.0151, ny = -0.0534, nz = 0.9985, arrowSide = "R" },
  { id = "c1_023_kyobashi_c1_e_yaesu", label = "Kyobashi JCT (C1 E <-> Yaesu) (92m)", x = 2440.19, y = 7880.96, z = 847.18, width = 7.15, hx = 0.2408, hy = 0.9706, nx = 0.0145, ny = -0.0039, nz = 0.9999, arrowSide = "L" },
  { id = "c1_024_kasumigaseki_c1_w", label = "Kasumigaseki (C1 W) (314m)", x = 42.58, y = 7881.03, z = 854.40, width = 6.94, hx = 0.8994, hy = 0.4371, nx = 0.0087, ny = 0.0207, nz = 0.9997, arrowSide = "L" },
  { id = "c1_025_kyobashi_c1_e_yaesu", label = "Kyobashi JCT (C1 E <-> Yaesu) (206m)", x = 2429.78, y = 7796.72, z = 847.05, width = 6.03, hx = 0.3771, hy = -0.9262, nx = -0.0018, ny = -0.0099, nz = 0.9999, arrowSide = "R" },
  { id = "c1_026_ginza_shintomicho_c1_e", label = "Ginza / Shintomicho (C1 E) (276m)", x = 2347.57, y = 7694.74, z = 847.34, width = 4.53, hx = 0.6409, hy = 0.7676, nx = -0.0054, ny = 0.0170, nz = 0.9998, arrowSide = "L" },
  { id = "c1_027_ginza_shintomicho_c1_e", label = "Ginza / Shintomicho (C1 E) (97m)", x = 2229.57, y = 7554.20, z = 847.05, width = 6.47, hx = -0.7064, hy = -0.7079, nx = 0.0098, ny = -0.0114, nz = 0.9999, arrowSide = "R" },
  { id = "c1_028_ginza_shintomicho_c1_e", label = "Ginza / Shintomicho (C1 E) (200m)", x = 2011.39, y = 7356.57, z = 846.86, width = 7.45, hx = 0.3294, hy = 0.9442, nx = 0.0794, ny = -0.0567, nz = 0.9952, arrowSide = "R" },
  { id = "c1_029_tanimachi_c1_outer_upper", label = "Tanimachi JCT — C1 Outer (Upper) -> Route 3 Shibuya", x = -558.13, y = 7334.57, z = 878.42, width = 7.45, hx = -0.6234, hy = -0.7819, nx = 0.0154, ny = -0.0036, nz = 0.9999, arrowSide = "L" },
  { id = "c1_030_tanimachi_c1_inner_lower", label = "Tanimachi JCT — C1 Inner (Lower) -> Route 3 Shibuya", x = -610.11, y = 7138.83, z = 874.88, width = 7.46, hx = -0.4057, hy = 0.9140, nx = -0.0229, ny = 0.0240, nz = 0.9995, arrowSide = "R" },
  -- === Route9_Tatsumi ===
  { id = "r9_032_kiba_fukagawa_route_9", label = "Kiba / Fukagawa (Route 9) (196m)", x = 5464.25, y = 7104.65, z = 862.67, width = 9.08, hx = 0.7692, hy = 0.6390, nx = -0.0000, ny = -0.0019, nz = 1.0000, arrowSide = "L" },
  { id = "r9_033_kiba_fukagawa_route_9", label = "Kiba / Fukagawa (Route 9) (49m)", x = 5458.36, y = 6914.18, z = 861.25, width = 8.62, hx = -0.1174, hy = 0.9931, nx = 0.0125, ny = 0.0382, nz = 0.9992, arrowSide = "L" },
  -- === C1_Core ===
  { id = "c1_034_shiodome_c1_kk_yaesu", label = "Shiodome JCT — C1 -> KK Line / Yaesu North Stub", x = 1372.80, y = 6600.66, z = 858.72, width = 7.45, hx = 0.5494, hy = 0.8356, nx = -0.0155, ny = 0.0037, nz = 0.9999, arrowSide = "R" },
  -- === Route9_Tatsumi ===
  { id = "r9_035_kiba_fukagawa_route_9", label = "Kiba / Fukagawa (Route 9) (551m)", x = 5687.16, y = 6385.70, z = 861.83, width = 4.93, hx = -0.6244, hy = 0.7811, nx = 0.0136, ny = -0.0328, nz = 0.9994, arrowSide = "R" },
  -- === C1_Core ===
  { id = "c1_035b_iikura_c1_inner_exit", label = "Iikura IC / Ichinohashi N (C1 Inner Exit)", x = -819.85, y = 6386.07, z = 870.02, width = 4.16, hx = 0.1524, hy = 0.9883, nx = -0.0124, ny = 0.0175, nz = 0.9998, arrowSide = "R" },
  { id = "c1_036_ichinohashi_c1_outer_upper", label = "Ichinohashi JCT — C1 Outer (Upper) -> Route 2 Meguro", x = -772.56, y = 6139.95, z = 871.14, width = 7.45, hx = 0.3855, hy = -0.9227, nx = 0.0382, ny = -0.0478, nz = 0.9981, arrowSide = "L" },
  { id = "c1_037_ichinohashi_c1_inner_lower", label = "Ichinohashi JCT — C1 Inner (Lower) -> Route 2 Meguro", x = -626.38, y = 6009.78, z = 863.51, width = 9.45, hx = -0.9996, hy = 0.0270, nx = 0.0199, ny = -0.0017, nz = 0.9998, arrowSide = "R" },
  { id = "c1_038_shiba_park_shibakoen_c1", label = "Shiba Park / Shibakoen (C1 S) (25m)", x = 275.36, y = 5726.27, z = 861.07, width = 7.45, hx = -0.9879, hy = 0.1550, nx = -0.0071, ny = -0.0123, nz = 0.9999, arrowSide = "R" },
  { id = "c1_038b_shibakoen_c1_inner_exit", label = "Shiba Park / Shibakoen IC (C1 Inner Exit)", x = 115.99, y = 5808.22, z = 860.76, width = 7.45, hx = 0.7072, hy = -0.7070, nx = 0.0412, ny = 0.0129, nz = 0.9991, arrowSide = "R" },
  -- === Route9_Tatsumi ===
  { id = "r9_039_tatsumi_route_9_sb", label = "Tatsumi JCT — Route 9 SB -> Wangan EB (Kasai)", x = 6112.53, y = 4989.80, z = 870.07, width = 7.96, hx = 0.1667, hy = -0.9860, nx = 0.0155, ny = -0.0017, nz = 0.9999, arrowSide = "R" },
  { id = "r9_040_tatsumi_wangan_eb_straight", label = "Tatsumi JCT — Wangan EB Straight (Kasai / Chiba)", x = 5530.07, y = 4521.16, z = 861.10, width = 13.47, hx = 0.9301, hy = 0.3673, nx = -0.0027, ny = 0.0150, nz = 0.9999, arrowSide = "L" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_041_shibaura_shibaura_pa_r1", label = "Shibaura JCT / Shibaura PA (R1 <-> R11) (398m)", x = 844.64, y = 4497.12, z = 855.85, width = 7.45, hx = -0.3842, hy = -0.9232, nx = -0.0436, ny = -0.0659, nz = 0.9969, arrowSide = "L" },
  { id = "k1_042_katsushima_suzugamori_r1_haneda", label = "Katsushima / Suzugamori (R1 Haneda) (260m)", x = 773.00, y = 4325.00, z = 859.26, width = 7.45, hx = -0.3843, hy = -0.9232, nx = 0.0154, ny = -0.0020, nz = 0.9999, arrowSide = "L" },
  -- === Route9_Tatsumi ===
  { id = "r9_043_ariake_wangan_wb_route", label = "Ariake / Wangan WB -> Route 357 Parallel Road", x = 4696.94, y = 4038.06, z = 853.47, width = 8.01, hx = -0.7934, hy = -0.6087, nx = 0.0135, ny = -0.0090, nz = 0.9999, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_044_katsushima_suzugamori_r1_haneda", label = "Katsushima / Suzugamori (R1 Haneda) (80m)", x = 646.79, y = 4021.97, z = 860.05, width = 7.27, hx = 0.3839, hy = 0.9234, nx = 0.0018, ny = 0.0044, nz = 1.0000, arrowSide = "L" },
  { id = "k1_045_katsushima_suzugamori_r1_haneda", label = "Katsushima / Suzugamori (R1 Haneda) (249m)", x = 578.96, y = 3858.46, z = 857.87, width = 7.27, hx = 0.3844, hy = 0.9232, nx = 0.0329, ny = 0.0792, nz = 0.9963, arrowSide = "L" },
  -- === Rainbow_Bridge_Ariake ===
  { id = "rb_046_rainbow_bridge_r11_eb", label = "Rainbow Bridge (R11 EB) -> Daiba IC Exit", x = 2326.51, y = 3741.49, z = 890.60, width = 4.98, hx = 0.9012, hy = 0.4333, nx = 0.0357, ny = 0.0330, nz = 0.9988, arrowSide = "R" },
  -- === Wangan_Bayshore ===
  { id = "wg_047_rinkai_fukutoshin_tokyo_port", label = "Rinkai-Fukutoshin / Tokyo Port Tunnel E (Wangan B) (76m)", x = 2874.68, y = 2826.90, z = 847.20, width = 12.03, hx = -0.3769, hy = -0.9262, nx = -0.0239, ny = -0.0335, nz = 0.9992, arrowSide = "R" },
  { id = "wg_048_rinkai_fukutoshin_tokyo_port", label = "Rinkai-Fukutoshin / Tokyo Port Tunnel E (Wangan B) (85m)", x = 2716.44, y = 2771.45, z = 846.66, width = 5.30, hx = 0.7755, hy = 0.6313, nx = -0.0072, ny = 0.0132, nz = 0.9999, arrowSide = "R" },
  { id = "wg_049_oi_minami_wangan_eb", label = "Oi Minami (Wangan EB) -> Route 357 / Port Tunnel Frontage", x = 2358.59, y = 2490.09, z = 847.78, width = 7.75, hx = 0.7571, hy = 0.6533, nx = 0.0000, ny = -0.0000, nz = 1.0000, arrowSide = "R" },
  { id = "wg_050_oi_minami_tokyo_port", label = "Oi Minami / Tokyo Port Tunnel W (Wangan B) (65m)", x = 2262.05, y = 2347.83, z = 849.82, width = 4.68, hx = -0.7550, hy = -0.6557, nx = 0.0563, ny = 0.0485, nz = 0.9972, arrowSide = "R" },
  { id = "wg_051_oi_wangan_wb_route", label = "Oi JCT (Wangan WB) -> Route 357 Southbound", x = 1061.04, y = 1296.18, z = 845.43, width = 12.46, hx = -0.6451, hy = -0.7641, nx = 0.0617, ny = 0.0009, nz = 0.9981, arrowSide = "R" },
  { id = "wg_052_oi_south_haneda_wangan", label = "Oi South / Haneda (Wangan SB) -> Route 357 Southbound", x = 971.86, y = -38.62, z = 853.92, width = 9.64, hx = -0.0425, hy = -0.9991, nx = -0.0001, ny = -0.0039, nz = 1.0000, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_053_haneda_ic_showa_jima", label = "Haneda IC / Showa-jima (R1 Haneda) (104m)", x = -191.41, y = -49.27, z = 857.98, width = 6.85, hx = 0.5015, hy = 0.8652, nx = 0.0094, ny = 0.0168, nz = 0.9998, arrowSide = "L" },
  { id = "k1_054_haneda_ic_showa_jima", label = "Haneda IC / Showa-jima (R1 Haneda) (142m)", x = -254.64, y = -277.95, z = 859.85, width = 6.85, hx = 0.2340, hy = 0.9722, nx = 0.0034, ny = 0.0143, nz = 0.9999, arrowSide = "L" },
  { id = "k1_055_haneda_ic_r1_haneda", label = "Haneda IC (R1 Haneda SB) -> Haneda / Ring Rd 8 Exit", x = -394.86, y = -584.30, z = 859.87, width = 6.85, hx = -0.5455, hy = -0.8381, nx = -0.0010, ny = -0.0016, nz = 1.0000, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_055b_oi_minami_wangan_nb", label = "Oi-Minami (Wangan NB) -> Route 357 Northbound", x = 906.32, y = -1041.19, z = 855.33, width = 9.13, hx = -0.0268, hy = 0.9996, nx = -0.0000, ny = -0.0028, nz = 1.0000, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_056_heiwajima_pa_heiwajima_ic", label = "Heiwajima PA / Heiwajima IC (R1 Haneda) (359m)", x = -453.39, y = -1149.52, z = 856.79, width = 7.70, hx = -0.7244, hy = 0.6894, nx = -0.0668, ny = 0.0213, nz = 0.9975, arrowSide = "R" },
  { id = "k1_057_heiwajima_pa_heiwajima_ic", label = "Heiwajima PA / Heiwajima IC (R1 Haneda) (52m)", x = -247.46, y = -1370.95, z = 855.10, width = 4.19, hx = -0.6765, hy = 0.7364, nx = 0.0031, ny = -0.0042, nz = 1.0000, arrowSide = "R" },
  { id = "k1_058_heiwajima_r1_haneda_sb", label = "Heiwajima (R1 Haneda SB) -> Heiwajima IC / Frontage", x = -11.42, y = -1732.82, z = 855.70, width = 12.17, hx = 0.0189, hy = -0.9998, nx = -0.0006, ny = 0.0012, nz = 1.0000, arrowSide = "R" },
  { id = "k1_059_heiwajima_r1_haneda_nb", label = "Heiwajima (R1 Haneda NB) -> Heiwajima / Oi Frontage", x = 178.46, y = -2244.69, z = 854.90, width = 7.70, hx = -0.4315, hy = 0.9021, nx = 0.0030, ny = -0.0063, nz = 1.0000, arrowSide = "R" },
  -- === Wangan_Bayshore ===
  { id = "wg_060_yotsuyakamicho_haneda_s_k1", label = "Yotsuyakamicho / Haneda S (K1 Yokohane) (1181m)", x = 1643.35, y = -3312.34, z = 850.45, width = 12.56, hx = -0.8717, hy = 0.4901, nx = 0.0339, ny = -0.0191, nz = 0.9992, arrowSide = "R" },
  { id = "wg_061_haneda_tunnel_w_wangan", label = "Haneda Tunnel W (Wangan NB) -> Route 357 / Haneda Exit", x = 1796.75, y = -3399.82, z = 843.46, width = 13.71, hx = -0.8070, hy = 0.5906, nx = 0.0343, ny = -0.0193, nz = 0.9992, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_062_yotsuyakamicho_haneda_s_k1", label = "Yotsuyakamicho / Haneda S (K1 Yokohane) (61m)", x = 825.60, y = -4193.36, z = 854.79, width = 7.70, hx = -0.2621, hy = -0.9650, nx = -0.0069, ny = 0.0220, nz = 0.9997, arrowSide = "R" },
  -- === Wangan_Bayshore ===
  { id = "wg_063_haneda_airport_central_wangan", label = "Haneda Airport Central (Wangan SB) -> Airport Exit", x = 3367.22, y = -4407.84, z = 850.03, width = 7.45, hx = 0.6185, hy = -0.7858, nx = -0.0018, ny = 0.0026, nz = 1.0000, arrowSide = "R" },
  { id = "wg_064_haneda_airport_airport_central", label = "Haneda Airport / Airport Central (Wangan B) (26m)", x = 3497.05, y = -4677.80, z = 851.88, width = 7.45, hx = -0.5383, hy = 0.8427, nx = 0.0297, ny = -0.0464, nz = 0.9985, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_065_yotsuyakamicho_haneda_s_k1", label = "Yotsuyakamicho / Haneda S (K1 Yokohane) (946m)", x = 83.10, y = -4740.91, z = 856.14, width = 4.20, hx = -0.3099, hy = -0.9508, nx = -0.0163, ny = -0.0502, nz = 0.9986, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_066_haneda_airport_central_wangan", label = "Haneda Airport Central (Wangan NB) -> Airport Exit", x = 3641.10, y = -4903.36, z = 851.82, width = 7.45, hx = -0.5373, hy = 0.8434, nx = -0.0017, ny = 0.0027, nz = 1.0000, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_067_daishi_daishi_pa_k1", label = "Daishi JCT / Daishi PA (K1 Yokohane <-> K6) (1102m)", x = -27.67, y = -5036.78, z = 859.72, width = 4.20, hx = 0.3963, hy = 0.9181, nx = 0.0051, ny = 0.0117, nz = 0.9999, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_068_haneda_wangan_ring_rd", label = "Haneda / Wangan Ring Rd 8 (Wangan B) (162m)", x = 4317.97, y = -5963.69, z = 851.05, width = 6.95, hx = -0.5371, hy = 0.8435, nx = 0.0332, ny = 0.0210, nz = 0.9992, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_069_daishi_daishi_pa_k1", label = "Daishi JCT / Daishi PA (K1 Yokohane <-> K6) (61m)", x = -325.18, y = -6036.25, z = 860.52, width = 4.20, hx = -0.0867, hy = -0.9962, nx = 0.0485, ny = -0.0744, nz = 0.9960, arrowSide = "R" },
  -- === Wangan_Bayshore ===
  { id = "wg_070_ukishima_wangan_wb_tokyo", label = "Ukishima JCT (Wangan WB) -> Tokyo Bay Aqua-Line", x = 4107.64, y = -8561.13, z = 841.71, width = 7.98, hx = -0.4846, hy = -0.8748, nx = 0.0072, ny = 0.0110, nz = 0.9999, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_071_asada_hamakawasaki_k1_yokohane", label = "Asada / Hamakawasaki (K1 Yokohane) (89m)", x = -2315.76, y = -8783.69, z = 858.72, width = 4.20, hx = -0.9369, hy = -0.3495, nx = -0.0137, ny = -0.0052, nz = 0.9999, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_072_ukishima_wangan_eb_tokyo", label = "Ukishima JCT (Wangan EB) -> Tokyo Bay Aqua-Line", x = 3813.74, y = -8830.99, z = 840.37, width = 7.88, hx = 0.6263, hy = 0.7796, nx = -0.0184, ny = -0.0152, nz = 0.9997, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_073_shioiri_tsurumi_k1_yokohane", label = "Shioiri / Tsurumi (K1 Yokohane) (659m)", x = -4094.78, y = -9839.28, z = 860.45, width = 4.19, hx = 0.7890, hy = 0.6144, nx = 0.0069, ny = 0.0063, nz = 1.0000, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_073b_higashi_ogishima_wangan_wb", label = "Higashi-Ogishima (Wangan WB) -> Route 357 / Kawasaki Port", x = 2048.93, y = -9961.71, z = 848.84, width = 5.92, hx = -0.8946, hy = -0.4469, nx = 0.0255, ny = 0.0127, nz = 0.9996, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_074_shioiri_tsurumi_k1_yokohane", label = "Shioiri / Tsurumi (K1 Yokohane) (12m)", x = -4664.93, y = -10195.13, z = 860.84, width = 4.22, hx = -0.8943, hy = -0.4475, nx = -0.0086, ny = -0.0047, nz = 1.0000, arrowSide = "L" },
  -- === Wangan_Bayshore ===
  { id = "wg_075_higashi_ogishima_wangan_eb", label = "Higashi-Ogishima (Wangan EB) -> Route 357 / Kawasaki Port", x = -61.15, y = -10974.00, z = 855.22, width = 6.94, hx = 0.8947, hy = 0.4467, nx = 0.0231, ny = 0.0115, nz = 0.9997, arrowSide = "R" },
  -- === Yokohane_R1_K1 ===
  { id = "k1_076_namamugi_k1_yokohane_k5", label = "Namamugi JCT (K1 Yokohane <-> K5 Daikoku) (329m)", x = -6923.14, y = -11133.08, z = 858.71, width = 3.78, hx = 0.9050, hy = 0.4255, nx = 0.0418, ny = 0.0192, nz = 0.9989, arrowSide = "L" },
  { id = "k1_077_namamugi_k1_yokohane_k5", label = "Namamugi JCT (K1 Yokohane <-> K5 Daikoku) (429m)", x = -7030.04, y = -11185.34, z = 859.85, width = 7.85, hx = 0.9295, hy = 0.3688, nx = 0.0043, ny = 0.0016, nz = 1.0000, arrowSide = "L" },
  { id = "k1_078_namamugi_k1_yokohane_nb", label = "Namamugi JCT (K1 Yokohane NB) -> K7 / Namamugi Exit", x = -7148.20, y = -11239.38, z = 860.45, width = 3.85, hx = 0.9175, hy = 0.3978, nx = 0.0042, ny = 0.0018, nz = 1.0000, arrowSide = "L" },
  { id = "k1_080_koyasu_higashi_kanagawa_k1", label = "Koyasu / Higashi-Kanagawa (K1 Yokohane) (202m)", x = -8066.52, y = -11618.58, z = 856.60, width = 4.10, hx = -0.9508, hy = -0.3098, nx = 0.0615, ny = 0.0201, nz = 0.9979, arrowSide = "R" },
  { id = "k1_081_koyasu_higashi_kanagawa_k1", label = "Koyasu / Higashi-Kanagawa (K1 Yokohane) (49m)", x = -8203.55, y = -11664.08, z = 851.24, width = 4.12, hx = -0.9491, hy = -0.3151, nx = -0.0000, ny = 0.0000, nz = 1.0000, arrowSide = "R" },
  { id = "k1_082_koyasu_higashi_kanagawa_k1", label = "Koyasu / Higashi-Kanagawa (K1 Yokohane) (37m)", x = -8286.36, y = -11666.28, z = 856.76, width = 5.95, hx = 0.9518, hy = 0.3068, nx = -0.0447, ny = -0.0145, nz = 0.9989, arrowSide = "R" },
  -- === Yokohama_Mirai_K3 ===
  { id = "k3_083_kinko_yokohama_sta_e", label = "Kinko JCT / Yokohama Sta. E (K1 <-> K2 Mitsuzawa) (468m)", x = -9759.20, y = -12581.40, z = 859.34, width = 7.70, hx = -0.6867, hy = -0.7269, nx = -0.0131, ny = -0.0141, nz = 0.9998, arrowSide = "R" },
  { id = "k3_084_kinko_k1_nb_k2", label = "Kinko JCT (K1 NB) -> K2 Mitsuzawa Line", x = -10219.85, y = -12960.04, z = 863.10, width = 3.81, hx = 0.6389, hy = 0.7693, nx = 0.0081, ny = 0.0097, nz = 0.9999, arrowSide = "L" },
  { id = "k3_085_minato_mirai_k1_sb", label = "Minato Mirai (K1 SB) -> Minato Mirai / Yokohama Sta. W", x = -10826.12, y = -13411.92, z = 870.59, width = 7.71, hx = -0.7712, hy = -0.6367, nx = 0.0000, ny = 0.0000, nz = 1.0000, arrowSide = "L" },
  { id = "k3_086_minato_mirai_k1_nb", label = "Minato Mirai (K1 NB) -> Minato Mirai / Yokohama Sta. W", x = -11049.39, y = -13719.24, z = 871.14, width = 8.66, hx = 0.0024, hy = 1.0000, nx = 0.0206, ny = -0.0048, nz = 0.9998, arrowSide = "R" },
  -- === Daikoku_K5 ===
  { id = "k5_087_daikoku_k5_sb_daikoku", label = "Daikoku JCT (K5 SB) -> Daikoku-futo / Pier Exit", x = -6140.90, y = -13761.26, z = 868.39, width = 5.94, hx = 0.3793, hy = -0.9253, nx = 0.0071, ny = -0.0161, nz = 0.9998, arrowSide = "R" },
  { id = "k5_088_daikoku_k5_nb_daikoku", label = "Daikoku JCT (K5 NB) -> Daikoku-futo / Pier Exit", x = -6113.28, y = -13897.02, z = 876.63, width = 6.43, hx = 0.0011, hy = 1.0000, nx = 0.0567, ny = 0.0269, nz = 0.9980, arrowSide = "L" },
  { id = "k5_089_daikoku_daikoku_pa_b", label = "Daikoku JCT / Daikoku PA (B <-> K5) (101m)", x = -6044.14, y = -14049.56, z = 875.60, width = 6.52, hx = -0.5871, hy = 0.8095, nx = 0.0423, ny = 0.0305, nz = 0.9986, arrowSide = "L" },
  -- === Yokohama_Mirai_K3 ===
  { id = "k3_090_minato_mirai_yokohama_n", label = "Minato Mirai / Yokohama N (K1 NB Exit)", x = -11034.71, y = -14079.32, z = 861.85, width = 4.10, hx = 0.0888, hy = 0.9960, nx = 0.0025, ny = 0.0261, nz = 0.9997, arrowSide = "L" },
  { id = "k3_091_sakuragicho_ishikawa_cho_k1", label = "Sakuragicho / Ishikawa-cho JCT (K1 <-> K3 Kariba) (223m)", x = -10795.34, y = -14583.68, z = 860.41, width = 4.15, hx = 0.6433, hy = -0.7656, nx = 0.0059, ny = -0.0076, nz = 1.0000, arrowSide = "R" },
  { id = "k3_092_ishikawa_cho_k1_nb", label = "Ishikawa-cho JCT (K1 NB) -> K3 Kariba / Sakuragicho Exit", x = -10655.60, y = -14813.78, z = 852.37, width = 17.68, hx = -0.6306, hy = 0.7761, nx = -0.0063, ny = 0.0075, nz = 1.0000, arrowSide = "R" },
  { id = "k3_092b_ishikawa_cho_k1_nb_exit", label = "Ishikawa-cho JCT (K1 NB) -> Local Exit Ramp", x = -10648.37, y = -14801.49, z = 850.80, width = 4.13, hx = -0.6389, hy = 0.7693, nx = 0.0244, ny = -0.0289, nz = 0.9993, arrowSide = "R" },
  { id = "k3_094_yokohama_park_ishikawa_cho", label = "Yokohama Park / Ishikawa-cho S (K3) (196m)", x = -9877.42, y = -15971.96, z = 841.02, width = 5.41, hx = 0.8536, hy = -0.5209, nx = -0.0059, ny = 0.0036, nz = 1.0000, arrowSide = "L" },
  { id = "k3_095_shin_yamashita_ic_k3", label = "Shin-Yamashita IC (K3) (356m)", x = -8114.81, y = -15969.82, z = 872.09, width = 4.94, hx = 0.9972, hy = -0.0751, nx = 0.0198, ny = -0.0215, nz = 0.9996, arrowSide = "R" },
  { id = "k3_096_honmoku_bayshore_b_sb", label = "Honmoku JCT (Bayshore B SB) -> Sachiura / Yokosuka Stub", x = -7076.96, y = -15977.16, z = 890.03, width = 12.99, hx = -0.1691, hy = -0.9856, nx = -0.0040, ny = -0.0236, nz = 0.9997, arrowSide = "L" },
  { id = "k3_097_yokohama_park_ishikawa_cho", label = "Yokohama Park / Ishikawa-cho S (K3) (89m)", x = -9786.22, y = -16020.67, z = 843.54, width = 5.46, hx = 0.8933, hy = -0.4495, nx = -0.0407, ny = 0.0204, nz = 0.9990, arrowSide = "L" },
  { id = "k3_098_shin_yamashita_ic_k3", label = "Shin-Yamashita IC (K3) (88m)", x = -8431.17, y = -16038.05, z = 867.29, width = 4.23, hx = 0.9319, hy = 0.3626, nx = -0.0216, ny = -0.0085, nz = 0.9997, arrowSide = "R" },
  { id = "k3_100_yokohama_park_ishikawa_cho", label = "Yokohama Park / Ishikawa-cho S (K3) (207m)", x = -9524.71, y = -16163.65, z = 844.07, width = 7.68, hx = 0.8576, hy = -0.5143, nx = -0.0018, ny = 0.0011, nz = 1.0000, arrowSide = "L" },
  { id = "k3_101_shin_yamashita_ic_k3", label = "Shin-Yamashita IC (K3) (277m)", x = -8717.44, y = -16165.79, z = 863.52, width = 7.75, hx = -0.9016, hy = -0.4325, nx = 0.0209, ny = 0.0098, nz = 0.9997, arrowSide = "L" },
  { id = "k3_102_shin_yamashita_ic_k3", label = "Shin-Yamashita IC (K3) (632m)", x = -9035.86, y = -16342.13, z = 862.17, width = 7.70, hx = -0.8876, hy = -0.4607, nx = -0.0224, ny = -0.0117, nz = 0.9997, arrowSide = "R" },
  { id = "k3_103_honmoku_honmoku_futo_b", label = "Honmoku JCT / Honmoku-futo (B <-> K3) (612m)", x = -7488.87, y = -16468.93, z = 861.75, width = 5.08, hx = -0.7211, hy = 0.6928, nx = -0.0019, ny = 0.0018, nz = 1.0000, arrowSide = "L" },
}

local cfg = {
  loopEnabled = true,
  customBarriers = {},
}

local rt = {
  spawnedCount = 0,
  blockedPoints = {},
  lastSpawnedFingerprint = nil,
  pendingRebuild = false,
  rebuildDelay = 0,
  rebuildRetries = 0,
  configLoaded = false,
  serverSynced = false,
  seqCounter = 0,
}

-- ============================================================================
-- Helpers
-- ============================================================================

local function logInfo(msg)
  if type(log) == "function" then
    log("I", C.LOG_TAG, tostring(msg))
  end
end

local function logWarn(msg)
  if type(log) == "function" then
    log("W", C.LOG_TAG, tostring(msg))
  end
end

local function roundN(val, decimals)
  local mult = 10 ^ (decimals or 2)
  return math.floor((val * mult) + 0.5) / mult
end

local function normalize2D(x, y)
  local nx = tonumber(x) or 0
  local ny = tonumber(y) or 1
  local len = math.sqrt(nx * nx + ny * ny)
  if len > 0.0001 then
    return nx / len, ny / len
  end
  return 0, 1
end

local function isBeamMP()
  if type(TriggerServerEvent) ~= "function" or type(AddEventHandler) ~= "function" then
    return false
  end
  if type(MPCoreNetwork) == "table" and type(MPCoreNetwork.isMPSession) == "function" then
    local ok, inMp = pcall(MPCoreNetwork.isMPSession)
    if ok and inMp ~= true then
      return false
    end
  end
  if type(MPGameNetwork) == "table" and type(MPGameNetwork.launcherConnected) == "function" then
    local ok, connected = pcall(MPGameNetwork.launcherConnected)
    if ok and connected == false then
      return false
    end
  end
  return true
end

local function isC1Level()
  if type(getMissionFilename) ~= "function" then
    return false
  end
  local ok, fn = pcall(getMissionFilename)
  if not ok or type(fn) ~= "string" or fn == "" then
    return false
  end
  local lower = string.lower(fn):gsub("\\", "/")
  return lower:match("^/?levels/c1/") ~= nil
end

local function isLocalMpAdmin()
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" then
    local mainExt = extensions.nohesi_main
    if type(mainExt.isAdmin) == "function" then
      local ok, val = pcall(mainExt.isAdmin)
      if ok and type(val) == "boolean" then
        return val
      end
    end
    if type(mainExt.isLocalAdmin) == "function" then
      local ok, val = pcall(mainExt.isLocalAdmin)
      if ok and type(val) == "boolean" then
        return val
      end
    end
    if type(mainExt.getState) == "function" then
      local ok, st = pcall(mainExt.getState)
      if ok and type(st) == "table" and type(st.isAdmin) == "boolean" then
        return st.isAdmin
      end
    end
  end
  return false
end

local function cloneCustomBarriers(list)
  local out = {}
  if type(list) ~= "table" then
    return out
  end
  for i = 1, #list do
    local b = list[i]
    if type(b) == "table" then
      out[#out + 1] = {
        id = b.id,
        label = b.label,
        x = b.x,
        y = b.y,
        z = b.z,
        width = b.width,
        hx = b.hx,
        hy = b.hy,
        arrowSide = (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L",
      }
    end
  end
  return out
end

local function getVehicleSpeedKmh(veh)
  if not veh then
    return 0
  end
  if type(veh.getVelocity) == "function" then
    local okVel, vel = pcall(veh.getVelocity, veh)
    if okVel and vel then
      local speedMps = nil
      if type(vel.length) == "function" then
        local okLen, len = pcall(vel.length, vel)
        if okLen and type(len) == "number" then
          speedMps = len
        end
      end
      if speedMps == nil then
        local vx = tonumber(vel.x) or 0
        local vy = tonumber(vel.y) or 0
        local vz = tonumber(vel.z) or 0
        speedMps = math.sqrt(vx * vx + vy * vy + vz * vz)
      end
      return speedMps * 3.6
    end
  end
  if type(veh.getID) == "function" and type(map) == "table" and type(map.objects) == "table" then
    local okId, vid = pcall(veh.getID, veh)
    local mObj = (okId and vid) and map.objects[vid] or nil
    if mObj and mObj.vel then
      local vx = tonumber(mObj.vel.x) or 0
      local vy = tonumber(mObj.vel.y) or 0
      local vz = tonumber(mObj.vel.z) or 0
      return math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6
    end
  end
  return 0
end

local function computeFingerprint()
  if not isC1Level() then
    return "non_c1"
  end
  local parts = {
    "c1",
    cfg.loopEnabled == true and "1" or "0",
    tostring(#cfg.customBarriers),
  }
  for i = 1, #cfg.customBarriers do
    local b = cfg.customBarriers[i]
    parts[#parts + 1] = string.format(
      "%s:%.2f,%.2f,%.2f,%.2f,%.3f,%.3f,%s",
      tostring(b.id or i),
      tonumber(b.x) or 0,
      tonumber(b.y) or 0,
      tonumber(b.z) or 0,
      tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M,
      tonumber(b.hx) or 0,
      tonumber(b.hy) or 1,
      (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L"
    )
  end
  return table.concat(parts, "|")
end

local function emitBarriersUpdated()
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiBarriersUpdated", M.getState())
  end
end

local function sanitizeBarrierEntry(raw, fallbackIdx)
  if type(raw) ~= "table" then
    return nil
  end
  local x = tonumber(raw.x)
  local y = tonumber(raw.y)
  local z = tonumber(raw.z)
  if not x or not y or not z then
    return nil
  end
  local hx, hy = normalize2D(raw.hx, raw.hy)
  local width = tonumber(raw.width) or C.CUSTOM_DEFAULT_WIDTH_M
  if width < C.MIN_BARRIER_WIDTH_M then width = C.MIN_BARRIER_WIDTH_M end
  if width > C.MAX_BARRIER_WIDTH_M then width = C.MAX_BARRIER_WIDTH_M end

  local id = (type(raw.id) == "string" and raw.id ~= "")
    and raw.id
    or ("custom_" .. tostring(fallbackIdx or 1))
  local label = (type(raw.label) == "string" and raw.label ~= "")
    and raw.label
    or ("Rampa #" .. tostring(fallbackIdx or 1))

  local arrowSide = (type(raw.arrowSide) == "string" and raw.arrowSide:upper() == "R") and "R" or "L"

  return {
    id = id,
    label = label,
    x = roundN(x, 2),
    y = roundN(y, 2),
    z = roundN(z, 2),
    width = roundN(width, 2),
    hx = roundN(hx, 3),
    hy = roundN(hy, 3),
    arrowSide = arrowSide,
  }
end

local function sanitizeCustomList(list)
  local out = {}
  if type(list) ~= "table" then
    return out
  end
  for i = 1, #list do
    if #out >= C.MAX_CUSTOM_BARRIERS then
      break
    end
    local entry = sanitizeBarrierEntry(list[i], #out + 1)
    if entry then
      out[#out + 1] = entry
    end
  end
  return out
end

local function loadConfig()
  cfg.loopEnabled = true
  cfg.customBarriers = {}
  rt.configLoaded = true
  rt.serverSynced = false

  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, data = pcall(jsonReadFile, C.CONFIG_PATH)
  if not ok or type(data) ~= "table" then
    return
  end
  if type(data.loopEnabled) == "boolean" then
    cfg.loopEnabled = data.loopEnabled
  end
  if type(data.customBarriers) == "table" then
    cfg.customBarriers = sanitizeCustomList(data.customBarriers)
  end
end

local function ensureConfigLoaded()
  if isBeamMP() then
    -- Never overwrite MP state or race with incoming server sync using local Solo JSON
    if not rt.configLoaded then
      cfg.loopEnabled = true
      cfg.customBarriers = {}
      rt.configLoaded = true
    end
    return
  end
  if rt.serverSynced or not rt.configLoaded then
    rt.serverSynced = false
    loadConfig()
  end
end

local function saveConfig()
  if type(jsonWriteFile) ~= "function" then
    return false
  end
  local payload = {
    loopEnabled = (cfg.loopEnabled == true),
    customBarriers = cfg.customBarriers,
  }
  local ok, err = pcall(jsonWriteFile, C.CONFIG_PATH, payload, true)
  if not ok then
    logWarn("Failed to save " .. C.CONFIG_PATH .. ": " .. tostring(err))
    return false
  end
  return true
end

local function pushPayloadToServer(payload)
  if not isBeamMP() or type(jsonEncode) ~= "function" or type(payload) ~= "table" then
    return false
  end
  local okEnc, encoded = pcall(jsonEncode, payload)
  if not okEnc or type(encoded) ~= "string" then
    return false
  end
  local okSend, err = pcall(TriggerServerEvent, "NoHesi_SetBarriers", encoded)
  if not okSend then
    logWarn("TriggerServerEvent(NoHesi_SetBarriers) failed: " .. tostring(err))
    return false
  end
  return true
end

local function pushToServer()
  return pushPayloadToServer({
    loopEnabled = (cfg.loopEnabled == true),
    customBarriers = cfg.customBarriers,
  })
end

-- ============================================================================
-- 3D Physical Barrier Spawning & Teardown (BeamNG v0.41 GE API)
-- ============================================================================

local function getSurfaceZ(x, y, fallbackZ, isOfficial)
  if be and type(be.getSurfaceHeightBelow) == "function" and type(vec3) == "function" then
    local probeUp = isOfficial and C.OFFICIAL_SURFACE_PROBE_UP_M or C.SURFACE_PROBE_UP_M
    local maxDelta = isOfficial and C.OFFICIAL_SURFACE_SNAP_MAX_DELTA_M or C.SURFACE_SNAP_MAX_DELTA_M
    local ok, sz = pcall(be.getSurfaceHeightBelow, be, vec3(x, y, fallbackZ + probeUp))
    if ok and type(sz) == "number" and math.abs(sz - fallbackZ) < maxDelta then
      return sz
    end
  end
  return fallbackZ
end

local function reloadPhysicsCollision()
  if be and type(be.reloadCollision) == "function" then
    local ok, err = pcall(be.reloadCollision, be)
    if not ok then
      logWarn("be:reloadCollision failed: " .. tostring(err))
    end
  end
end

local function destroyBarriers(shouldReloadCollision)
  local hadAny = (rt.spawnedCount > 0)
  rt.spawnedCount = 0
  rt.blockedPoints = {}
  rt.lastSpawnedFingerprint = nil

  if scenetree and type(scenetree.findObject) == "function" then
    local okFind, grp = pcall(scenetree.findObject, C.GROUP_NAME)
    if okFind and grp then
      hadAny = true
      pcall(grp.delete, grp)
    end
  end

  if shouldReloadCollision and hadAny then
    reloadPhysicsCollision()
  end
end

local function createBarrierGroup()
  if not scenetree or not scenetree.MissionGroup then
    return nil
  end
  if type(createObject) ~= "function" then
    return nil
  end
  local ok, grp = pcall(createObject, "SimGroup")
  if not ok or not grp then
    return nil
  end
  local okSave = pcall(function() grp.canSave = false end)
  if not okSave then
    pcall(grp.delete, grp)
    return nil
  end
  local okReg, resReg = pcall(grp.registerObject, grp, C.GROUP_NAME)
  if not okReg or resReg == false then
    pcall(grp.delete, grp)
    return nil
  end
  local okAdd = pcall(scenetree.MissionGroup.addObject, scenetree.MissionGroup, grp)
  if not okAdd then
    pcall(grp.delete, grp)
    return nil
  end
  return grp
end

local function spawnStaticShape(group, uniqueName, shapePath, px, py, pz, quat)
  if not group or type(createObject) ~= "function" then
    return false
  end
  local ok, obj = pcall(createObject, "TSStatic")
  if not ok or not obj then
    return false
  end

  local okSetup, setupErr = pcall(function()
    if type(obj.setField) == "function" then
      obj:setField("shapeName", 0, shapePath)
      obj:setField("collisionType", 0, "Collision Mesh")
    else
      obj.shapeName = shapePath
    end
    obj.canSave = false

    if quat and type(obj.setPosRot) == "function" then
      obj:setPosRot(px, py, pz, quat.x, quat.y, quat.z, quat.w)
    elseif type(obj.setPosition) == "function" and type(vec3) == "function" then
      obj:setPosition(vec3(px, py, pz))
    end
  end)

  if not okSetup then
    logWarn("TSStatic field setup failed for " .. tostring(uniqueName) .. ": " .. tostring(setupErr))
    pcall(obj.delete, obj)
    return false
  end

  local okReg, resReg = pcall(obj.registerObject, obj, uniqueName)
  if not okReg or resReg == false then
    logWarn("TSStatic registerObject failed for " .. tostring(uniqueName) .. ": " .. tostring(resReg))
    pcall(obj.delete, obj)
    return false
  end

  local okAdd, addErr = pcall(group.addObject, group, obj)
  if not okAdd then
    logWarn("TSStatic group:addObject failed for " .. tostring(uniqueName) .. ": " .. tostring(addErr))
    pcall(obj.delete, obj)
    return false
  end

  return true
end

local function spawnBarrierRow(group, b, rowIndex, isOfficial)
  if not group or type(b) ~= "table" then
    return 0
  end
  if type(vec3) ~= "function" or type(quatFromDir) ~= "function" then
    return 0
  end

  local official = (isOfficial == true)
  local hx, hy = normalize2D(b.hx, b.hy)

  -- True 3D road pitch & banking basis from verified .dae surface normal (nx, ny, nz)
  local up = vec3(0, 0, 1)
  local bnx, bny, bnz = tonumber(b.nx), tonumber(b.ny), tonumber(b.nz)
  if bnx and bny and bnz then
    local nLen = math.sqrt(bnx * bnx + bny * bny + bnz * bnz)
    if nLen > 0.1 then
      up = vec3(bnx / nLen, bny / nLen, bnz / nLen)
    end
  end

  local rawFwd = vec3(hx, hy, 0)
  local fwdProj = rawFwd - up * rawFwd:dot(up)
  local fwd = (fwdProj:length() > 0.0001) and fwdProj:normalized() or rawFwd
  local leftRaw = up:cross(fwd)
  local left = (leftRaw:length() > 0.0001) and leftRaw:normalized() or vec3(-hy, hx, 0)
  local right = -left

  -- Exact visual span (3.07m) & 2.98m tile step with ±1.5cm anti-Z-fighting stagger
  local width = tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M
  local unitCount = math.max(1, math.ceil(width / C.BARRIER_UNIT_TILE_STEP_M))
  local halfSpan = math.max(0, (width - C.BARRIER_UNIT_VISUAL_W_M) * 0.5)

  -- Concrete barrier (.dae width 3.07m, colmesh 3.00m): UV du/dx = -0.283 on BOTH +Y and -Y faces,
  -- so -fwd shows <<<< (LEFT) while rotating 180 deg (+fwd) flips painted chevrons to >>>> (RIGHT).
  local isRightArrow = (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R")
  local concreteDir = isRightArrow and fwd or (-fwd)
  local okRot, concreteQuat = pcall(quatFromDir, concreteDir, up)
  if not okRot or not concreteQuat then
    return 0
  end

  local spawned = 0
  rt.seqCounter = rt.seqCounter + 1
  local prefix = string.format("nohesi_bar_%d_%d", rt.seqCounter, rowIndex)

  -- Tile concrete arrow barriers along the 3D road plane strictly within ±width/2 (zero wall punch-through)
  for i = 1, unitCount do
    local lateral = (unitCount == 1) and 0 or (-halfSpan + ((i - 1) / (unitCount - 1)) * (halfSpan * 2.0))
    local stagger = (unitCount > 1) and ((i % 2 == 1) and C.BARRIER_UNIT_STAGGER_M or -C.BARRIER_UNIT_STAGGER_M) or 0
    local ux = b.x + left.x * lateral + fwd.x * stagger
    local uy = b.y + left.y * lateral + fwd.y * stagger
    local uzPlane = b.z + left.z * lateral + fwd.z * stagger
    local uz = getSurfaceZ(ux, uy, uzPlane, official)
    local name = string.format("%s_c%d", prefix, i)
    if spawnStaticShape(group, name, C.SHAPE_CONCRETE, ux, uy, uz, concreteQuat) then
      spawned = spawned + 1
    end
  end

  -- Luminous arrowboard 1.8m behind center along the 3D road plane.
  -- arrowboard_L.dae / arrowboard_R.dae glowing LED panel normal is local +X; in quatFromDir(dir, up),
  -- +X = dir x up, so dir = right = fwd x up yields +X = (fwd x up) x up = -fwd pointing into incoming traffic.
  local okBoardRot, boardQuat = pcall(quatFromDir, right, up)
  if okBoardRot and boardQuat then
    local ax = b.x + fwd.x * C.ARROWBOARD_BEHIND_M
    local ay = b.y + fwd.y * C.ARROWBOARD_BEHIND_M
    local azPlane = b.z + fwd.z * C.ARROWBOARD_BEHIND_M
    local az = getSurfaceZ(ax, ay, azPlane, official)
    local boardName = prefix .. "_ab"
    local boardShape = isRightArrow and C.SHAPE_ARROWBOARD_R or C.SHAPE_ARROWBOARD
    if spawnStaticShape(group, boardName, boardShape, ax, ay, az, boardQuat) then
      spawned = spawned + 1
    end
  end

  return spawned
end

local function rebuildBarriers(forceRebuild)
  ensureConfigLoaded()

  local fp = computeFingerprint()
  if not forceRebuild and rt.lastSpawnedFingerprint ~= nil and rt.lastSpawnedFingerprint == fp then
    local intact = true
    if rt.spawnedCount > 0 then
      local okFind, existingGrp = false, nil
      if scenetree and type(scenetree.findObject) == "function" then
        okFind, existingGrp = pcall(scenetree.findObject, C.GROUP_NAME)
      end
      intact = (okFind and existingGrp ~= nil)
    end
    if intact then
      return rt.spawnedCount
    end
  end

  local hadPrev = (rt.spawnedCount > 0)
  destroyBarriers(false)

  if not isC1Level() then
    rt.lastSpawnedFingerprint = fp
    if hadPrev then
      reloadPhysicsCollision()
    end
    emitBarriersUpdated()
    return 0
  end

  if not scenetree or not scenetree.MissionGroup then
    return 0
  end

  local activeList = {}
  local officialCount = 0
  if cfg.loopEnabled == true then
    for i = 1, #OFFICIAL_BARRIERS do
      activeList[#activeList + 1] = OFFICIAL_BARRIERS[i]
    end
    officialCount = #OFFICIAL_BARRIERS
  end
  for i = 1, #cfg.customBarriers do
    activeList[#activeList + 1] = cfg.customBarriers[i]
  end

  if #activeList == 0 then
    rt.lastSpawnedFingerprint = fp
    if hadPrev then
      reloadPhysicsCollision()
    end
    emitBarriersUpdated()
    return 0
  end

  local group = createBarrierGroup()
  if not group then
    logWarn("Could not create SimGroup " .. C.GROUP_NAME)
    return 0
  end

  local totalSpawned = 0
  local pts = {}
  for i = 1, #activeList do
    local b = activeList[i]
    local bhx, bhy = normalize2D(b.hx, b.hy)
    totalSpawned = totalSpawned + spawnBarrierRow(group, b, i, i <= officialCount)
    pts[#pts + 1] = {
      x = b.x,
      y = b.y,
      z = b.z,
      hx = bhx,
      hy = bhy,
      width = tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M,
      radius = C.BLOCKED_POINT_RADIUS_M,
    }
  end

  rt.spawnedCount = totalSpawned
  rt.blockedPoints = pts
  rt.lastSpawnedFingerprint = (totalSpawned > 0) and fp or nil

  -- Single collision rebuild after all TSStatic barriers are registered
  reloadPhysicsCollision()
  emitBarriersUpdated()

  logInfo(string.format(
    "Rebuilt C1 barriers: loop=%s, rows=%d (official=%d, custom=%d), objects=%d",
    tostring(cfg.loopEnabled == true),
    #activeList,
    cfg.loopEnabled and #OFFICIAL_BARRIERS or 0,
    #cfg.customBarriers,
    totalSpawned
  ))
  return totalSpawned
end

local function scheduleRebuild(delaySec)
  rt.pendingRebuild = true
  rt.rebuildDelay = tonumber(delaySec) or C.MISSION_START_DELAY_SEC
  rt.rebuildRetries = 0
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.isC1Level()
  return isC1Level()
end

function M.isLoopActive()
  return isC1Level() and (cfg.loopEnabled == true)
end

function M.getBlockedPoints()
  return rt.blockedPoints
end

function M.getMapBarriers()
  ensureConfigLoaded()
  if not isC1Level() then
    return {}
  end

  local out = {}
  if cfg.loopEnabled == true then
    for i = 1, #OFFICIAL_BARRIERS do
      local b = OFFICIAL_BARRIERS[i]
      local hx, hy = normalize2D(b.hx, b.hy)
      out[#out + 1] = {
        id = b.id,
        label = b.label,
        x = roundN(tonumber(b.x) or 0, 2),
        y = roundN(tonumber(b.y) or 0, 2),
        z = roundN(tonumber(b.z) or 0, 2),
        width = roundN(tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M, 2),
        hx = roundN(hx, 3),
        hy = roundN(hy, 3),
        arrowSide = (b.arrowSide == "R") and "R" or "L",
        isCustom = false,
      }
    end
  end

  for i = 1, #cfg.customBarriers do
    local b = cfg.customBarriers[i]
    if type(b) == "table" then
      local hx, hy = normalize2D(b.hx, b.hy)
      out[#out + 1] = {
        id = tostring(b.id or ("custom_" .. tostring(i))),
        label = tostring(b.label or ("Rampa #" .. tostring(i))),
        x = roundN(tonumber(b.x) or 0, 2),
        y = roundN(tonumber(b.y) or 0, 2),
        z = roundN(tonumber(b.z) or 0, 2),
        width = roundN(tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M, 2),
        hx = roundN(hx, 3),
        hy = roundN(hy, 3),
        arrowSide = (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L",
        isCustom = true,
      }
    end
  end

  return out
end

function M.getState()
  ensureConfigLoaded()
  return {
    isC1 = isC1Level(),
    loopEnabled = (cfg.loopEnabled == true),
    officialCount = #OFFICIAL_BARRIERS,
    customCount = #cfg.customBarriers,
    customBarriers = cfg.customBarriers,
    activeObjects = rt.spawnedCount,
  }
end

function M.setLoopEnabled(v)
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level", enabled = (cfg.loopEnabled == true) }
  end
  local nextEnabled = (v == true)
  if isBeamMP() and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar barreiras da sala.",
      enabled = (cfg.loopEnabled == true),
    }
  end

  cfg.loopEnabled = nextEnabled
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, enabled = (cfg.loopEnabled == true) }
end

function M.addCustomBarrierAtPlayer(label, arrowSide)
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end
  if isBeamMP() and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar barreiras da sala.",
    }
  end

  if #cfg.customBarriers >= C.MAX_CUSTOM_BARRIERS then
    logWarn("Custom barrier limit reached (" .. tostring(C.MAX_CUSTOM_BARRIERS) .. ").")
    return { ok = false, error = "max_barriers_reached" }
  end

  if not be or type(be.getPlayerVehicle) ~= "function" then
    return { ok = false, error = "no_player_vehicle" }
  end
  local okVeh, veh = pcall(be.getPlayerVehicle, be, 0)
  if not okVeh or not veh then
    return { ok = false, error = "no_player_vehicle" }
  end

  local speedKmh = getVehicleSpeedKmh(veh)
  if speedKmh > C.MAX_PLACE_SPEED_KMH then
    logWarn(string.format(
      "Blocked custom barrier placement while moving (%.1f km/h > %.0f km/h).",
      speedKmh,
      C.MAX_PLACE_SPEED_KMH
    ))
    return {
      ok = false,
      error = "vehicle_moving",
      speedKmh = roundN(speedKmh, 1),
      maxSpeedKmh = C.MAX_PLACE_SPEED_KMH,
    }
  end

  local okPos, pos = pcall(veh.getPosition, veh)
  local okDir, fwd = pcall(veh.getDirectionVector, veh)
  if not okPos or not pos or not okDir or not fwd then
    return { ok = false, error = "invalid_vehicle_transform" }
  end

  local hx, hy = normalize2D(fwd.x, fwd.y)
  local bx = (tonumber(pos.x) or 0) + hx * C.CUSTOM_PLACE_AHEAD_M
  local by = (tonumber(pos.y) or 0) + hy * C.CUSTOM_PLACE_AHEAD_M
  local bz = getSurfaceZ(bx, by, tonumber(pos.z) or 0, false)

  local idx = #cfg.customBarriers + 1
  local entry = sanitizeBarrierEntry({
    id = string.format("custom_%d_%d", os.time and os.time() or 0, idx),
    label = (type(label) == "string" and label ~= "") and label or ("Rampa #" .. tostring(idx)),
    x = bx,
    y = by,
    z = bz,
    width = C.CUSTOM_DEFAULT_WIDTH_M,
    hx = hx,
    hy = hy,
    arrowSide = arrowSide,
  }, idx)

  if not entry then
    return { ok = false, error = "invalid_entry" }
  end

  cfg.customBarriers[#cfg.customBarriers + 1] = entry
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, barrier = entry, count = #cfg.customBarriers }
end

function M.removeLastCustomBarrier()
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end
  if #cfg.customBarriers == 0 then
    return { ok = false, error = "no_custom_barriers" }
  end

  if isBeamMP() and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar barreiras da sala.",
    }
  end

  table.remove(cfg.customBarriers)
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, count = #cfg.customBarriers }
end

function M.clearCustomBarriers()
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end

  if isBeamMP() and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar barreiras da sala.",
    }
  end

  cfg.customBarriers = {}
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, count = 0 }
end

function M.applyServerSync(payload)
  local data = payload
  if type(payload) == "string" and type(jsonDecode) == "function" then
    local okDec, decoded = pcall(jsonDecode, payload)
    if okDec and type(decoded) == "table" then
      data = decoded
    end
  end

  if type(data) ~= "table" then
    return false
  end

  rt.configLoaded = true
  rt.serverSynced = true

  if type(data.loopEnabled) == "boolean" then
    cfg.loopEnabled = data.loopEnabled
  end
  if type(data.customBarriers) == "table" then
    cfg.customBarriers = sanitizeCustomList(data.customBarriers)
  end

  -- Never overwrite user's Solo nohesi_c1_barriers.json with MP server sync state
  if not isBeamMP() then
    saveConfig()
  end

  if scenetree and scenetree.MissionGroup then
    rt.pendingRebuild = false
    rebuildBarriers()
  else
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  emitBarriersUpdated()
  return true
end

function M.rebuild()
  return rebuildBarriers(true)
end

-- ============================================================================
-- BeamNG Lifecycle Hooks
-- ============================================================================

function M.onUpdate(dtReal, dtSim)
  if not rt.pendingRebuild then
    return
  end

  local dt = (type(dtReal) == "number" and dtReal > 0) and dtReal or ((type(dtSim) == "number" and dtSim > 0) and dtSim or 0.016)
  rt.rebuildDelay = rt.rebuildDelay - dt
  if rt.rebuildDelay > 0 then
    return
  end

  if not isC1Level() then
    rt.pendingRebuild = false
    destroyBarriers(false)
    return
  end

  if not scenetree or not scenetree.MissionGroup then
    rt.rebuildRetries = rt.rebuildRetries + 1
    if rt.rebuildRetries <= C.MISSION_MAX_RETRIES then
      rt.rebuildDelay = C.MISSION_RETRY_DELAY_SEC
      return
    end
    rt.pendingRebuild = false
    logWarn("MissionGroup unavailable after retries; skipping C1 barrier build.")
    return
  end

  rt.pendingRebuild = false
  rebuildBarriers()
end

function M.onClientStartMission()
  ensureConfigLoaded()
  destroyBarriers(false)
  scheduleRebuild(C.MISSION_START_DELAY_SEC)
end

function M.onClientEndMission()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  rt.configLoaded = false
  rt.serverSynced = false
  destroyBarriers(false)
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    rt.pendingRebuild = false
    rt.rebuildDelay = 0
    -- Prevent solo barrier config load on onWorldReadyState(0) from racing with incoming MP server barrier sync
    local mpActive = isBeamMP()
    if not mpActive and rt.serverSynced == true and type(MPGameNetwork) == "table" then
      if type(MPGameNetwork.launcherConnected) == "function" then
        local okConn, conn = pcall(MPGameNetwork.launcherConnected)
        mpActive = (okConn and conn == true)
      else
        mpActive = true
      end
    end
    if not mpActive then
      rt.configLoaded = false
      rt.serverSynced = false
    end
    destroyBarriers(false)
  elseif readyState == 2 then
    ensureConfigLoaded()
    scheduleRebuild(C.MISSION_START_DELAY_SEC)
  end
end

function M.onExtensionLoaded()
  ensureConfigLoaded()
  if scenetree and scenetree.MissionGroup and isC1Level() then
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  logInfo("NoHesi v6.5.0 C1 physical barrier extension loaded.")
end

function M.onExtensionUnloaded()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  destroyBarriers(isC1Level())
end

return M
