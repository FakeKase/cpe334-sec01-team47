-- UAT-D01: the seeded items had no location or description, so the detail page could not show them (FR-05, AC-128).
-- Data only, no schema change. An item is filled only when both fields are empty, so nothing a Custodian typed is overwritten.
-- Safe to run twice. The values match prisma/seedData.ts, which test TEST-150 checks.
UPDATE "Item" SET "location" = 'Equipment room, cabinet A', "description" = 'Arduino Uno R3 board with USB cable. ATmega328P, 14 digital I/O pins.' WHERE "assetTag" = 'CPE-0001' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, cabinet A', "description" = 'Arduino Uno R3 board with USB cable. ATmega328P, 14 digital I/O pins.' WHERE "assetTag" = 'CPE-0002' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, cabinet A', "description" = 'ESP32 DevKit board with Wi-Fi and Bluetooth, supplied with a USB cable.' WHERE "assetTag" = 'CPE-0003' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, cabinet B', "description" = 'Raspberry Pi 5 kit with power supply, case and microSD card.' WHERE "assetTag" = 'CPE-0101' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, cabinet B', "description" = 'Raspberry Pi 4 kit with power supply, case and microSD card.' WHERE "assetTag" = 'CPE-0102' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, bench shelf C', "description" = 'Rigol DS1054Z four-channel 50 MHz digital oscilloscope with probes.' WHERE "assetTag" = 'CPE-0201' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, bench shelf C', "description" = 'Fluke 117 digital multimeter with test leads.' WHERE "assetTag" = 'CPE-0202' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, bench shelf C', "description" = 'Bench power supply with adjustable DC output and output leads.' WHERE "assetTag" = 'CPE-0203' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, rack D', "description" = 'Epson portable projector with HDMI and power cables.' WHERE "assetTag" = 'CPE-0301' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, rack D', "description" = 'Wireless microphone set with receiver and handheld microphones.' WHERE "assetTag" = 'CPE-0302' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, bench shelf C', "description" = 'Logic analyzer, currently under maintenance.' WHERE "assetTag" = 'CPE-0901' AND "location" IS NULL AND "description" IS NULL;
UPDATE "Item" SET "location" = 'Equipment room, bench shelf C', "description" = 'Retired cathode-ray tube oscilloscope, kept for the record.' WHERE "assetTag" = 'CPE-0999' AND "location" IS NULL AND "description" IS NULL;
