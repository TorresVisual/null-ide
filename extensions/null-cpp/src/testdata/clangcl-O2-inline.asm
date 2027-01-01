	.def	@feat.00;
	.scl	3;
	.type	0;
	.endef
	.globl	@feat.00
@feat.00 = 0
	.intel_syntax noprefix
	.file	"first.cpp"
	.def	"?first@@YAHPEBH@Z";
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,"?first@@YAHPEBH@Z",unique,0
	.globl	"?first@@YAHPEBH@Z"             # -- Begin function ?first@@YAHPEBH@Z
	.p2align	4
"?first@@YAHPEBH@Z":                    # @"?first@@YAHPEBH@Z"
.Lfunc_begin0:
	.cv_func_id 0
# %bb.0:
	#DEBUG_VALUE: first:p <- $rcx
	#DEBUG_VALUE: load:p <- $rcx
	.cv_file	1 "C:\\proj\\load.h" "D72E5936C58646F0475D408CF9C8B60F" 1
	.cv_file	2 "C:\\proj\\first.cpp" "31F858171DEDF96BC4B2EBB4DC0C6B5C" 1
	.cv_inline_site_id 1 within 0 inlined_at 2 4 0
	.cv_loc	1 1 2 0                         # load.h:2:0
	mov	eax, dword ptr [rcx]
.Ltmp0:
	.cv_loc	0 2 4 0                         # first.cpp:4:0
	inc	eax
	ret
.Ltmp1:
.Lfunc_end0:
                                        # -- End function
	.section	.drectve,"yni"
	.ascii	" /DEFAULTLIB:msvcrtd.lib"
	.ascii	" /DEFAULTLIB:oldnames.lib"
