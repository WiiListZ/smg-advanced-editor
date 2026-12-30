#include "syati.h"

// Brings the code of the mod into the game. While the game makes its first heaps, the file is read from the
// disc, its places are filled in and its hooks are put where they belong. The file has the form Kamek writes,
// so code built with Syati's tools works with this too.
extern "C" const char cCodePath[]; // written by the editor: "/CustomCode/CustomCode_SB4E.bin"

namespace {
	struct Header {
		char magic[6]; // "Kamek"
		u16 version;
		u32 emptySize;
		u32 codeSize;
	};
	enum Command { ADDR32 = 1, ADDR16_LO = 4, ADDR16_HI = 5, ADDR16_HA = 6, REL24 = 10, WRITE32 = 32, WRITE16, WRITE8, IF_ADDR32, IF_WRITE32, IF_WRITE16, IF_WRITE8, BRANCH = 64, BRANCH_LINK = 65 };
	const u32 ABSOLUTE = 0xFFFFFE;

	u32 sTaken;

	inline u32 even(u32 size) { return (size + 31) & ~31; }

	void write(u32 command, u32 at, u32 target, u32 value, u32 before) {
		u32* p = (u32*)at;
		u16* pHalf = (u16*)at;
		u8* pByte = (u8*)at;
		switch (command) {
		case ADDR32: *p = target; break;
		case ADDR16_LO: *pHalf = (u16)target; break;
		case ADDR16_HI: *pHalf = (u16)(target >> 16); break;
		case ADDR16_HA: *pHalf = (u16)((target + 0x8000) >> 16); break;
		case BRANCH:
		case BRANCH_LINK: *p = 0x48000000 | (command & 1);
		case REL24: *p = (*p & 0xFC000003) | ((target - at) & 0x03FFFFFC); break;
		case WRITE32: *p = value; break;
		case WRITE16: *pHalf = (u16)value; break;
		case WRITE8: *pByte = (u8)value; break;
		case IF_ADDR32: if (*p == before) *p = target; break;
		case IF_WRITE32: if (*p == before) *p = value; break;
		case IF_WRITE16: if (*pHalf == (u16)before) *pHalf = (u16)value; break;
		case IF_WRITE8: if (*pByte == (u8)before) *pByte = (u8)value; break;
		default: OSReport("[Code] unknown command %d\n", command);
		}
	}

	void load(JKRHeap* pRoot) {
		DVDFileInfo file;
		s32 entry = DVDConvertPathToEntrynum(cCodePath);
		if (entry < 0 || !DVDFastOpen(entry, &file))
			return;
		u32 length = file.mLength;
		u8 room[64];
		Header* pHeader = (Header*)even((u32)room);
		DVDReadPrio(&file, pHeader, 32, 0, 2);
		u32 head = pHeader->version >= 2 ? 32 : 16;
		u32 codeSize = pHeader->codeSize;
		u32 emptySize = pHeader->emptySize;
		if (pHeader->magic[0] != 'K' || pHeader->magic[4] != 'k' || length < head + codeSize) {
			OSReport("[Code] %s is not a file of code\n", cCodePath);
			DVDClose(&file);
			return;
		}
		// The whole file is read where the code stays. What tells how to put it together is at its end, where
		// the memory that starts empty comes afterwards.
		u32 linkSize = length - head - codeSize;
		u32 size = even(head + codeSize + (linkSize > emptySize ? linkSize : emptySize)) + 32;
		u8* pBlock = (u8*)JKRHeap::alloc(size, 32, pRoot);
		if (pBlock == NULL) {
			OSReport("[Code] no room for %d bytes\n", size);
			DVDClose(&file);
			return;
		}
		sTaken = size;
		DVDReadPrio(&file, pBlock, even(length), 0, 2);
		DVDClose(&file);

		u32 text = (u32)pBlock + head;
		const u32* p = (const u32*)(text + codeSize);
		const u32* pEnd = (const u32*)((u32)p + (linkSize & ~3));
		while (p < pEnd) {
			u32 command = *p >> 24;
			u32 at = *p++ & 0xFFFFFF;
			bool far = at == ABSOLUTE;
			at = far ? *p++ : text + at;
			u32 value = *p++;
			u32 before = command >= IF_ADDR32 && command <= IF_WRITE8 ? *p++ : 0;
			write(command, at, (value & 0x80000000) != 0 ? value : text + value, value, before);
			if (far) {
				DCStoreRange((void*)(at & ~31), 32);
				ICInvalidateRange((void*)(at & ~31), 32);
			}
		}
		u32* pEmpty = (u32*)(text + codeSize);
		for (u32 i = 0; i < (size - head - codeSize) / 4; i++)
			pEmpty[i] = 0;
		DCStoreRange(pBlock, size);
		ICInvalidateRange(pBlock, size);
		OSReport("[Code] %d bytes at %p\n", codeSize + emptySize, (void*)text);
	}
}

// Both are calls inside HeapMemoryWatcher::createHeaps.
extern "C" JKRHeap* loadCode(u32 size, JKRHeap* pRoot, bool flag) {
	load(pRoot);
	return HeapMemoryWatcherFunction::createExpHeap(size, pRoot, flag);
}
// What stays for good keeps the size it always had: the heap of the levels is a little smaller instead.
extern "C" u32 roomLeft(JKRHeap* pRoot, int align) { return pRoot->getMaxAllocatableSize(align) + sTaken; }
