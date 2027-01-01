	.file	"main.cpp"
	.intel_syntax noprefix
	.text
.Ltext0:
	.file 0 "/mnt/c/proj/build-gcc" "/mnt/c/proj/main.cpp"
	.p2align 4
	.globl	_Z4picki
	.type	_Z4picki, @function
_Z4picki:
.LFB34:
	.file 1 "/mnt/c/proj/main.cpp"
	.loc 1 9 17
	.cfi_startproc
	endbr64
.LBB16:
.LBB17:
	.file 2 "/mnt/c/proj/util.h"
	.loc 2 2 16
	lea	eax, [rdi+rdi]
	cmp	edi, 4
	ja	.L1
	mov	edi, edi
	lea	rax, CSWTCH.3[rip]
	mov	eax, DWORD PTR [rax+rdi*4]
.L1:
.LBE17:
.LBE16:
	.loc 1 18 1
	ret
	.cfi_endproc
.LFE34:
	.size	_Z4picki, .-_Z4picki
	.section	.rodata.str1.1,"aMS",@progbits,1
.LC0:
	.string	"%d\n"
	.section	.text.startup,"ax",@progbits
	.p2align 4
	.globl	main
	.type	main, @function
main:
.LFB35:
	.loc 1 20 28
	.cfi_startproc
	endbr64
	push	rbx
	.cfi_def_cfa_offset 16
	.cfi_offset 3, -16
.LBB18:
	.loc 1 22 23 discriminator 1
	test	edi, edi
	jle	.L10
	movsx	rdi, edi
	xor	eax, eax
	lea	rsi, CSWTCH.3[rip]
.LBE18:
	.loc 1 21 9
	xor	ebx, ebx
	.p2align 4,,10
	.p2align 3
.L9:
.LBB27:
.LBB19:
.LBB20:
	.loc 1 6 16
	mov	ecx, eax
.LBE20:
.LBE19:
.LBB22:
.LBB23:
.LBB24:
.LBB25:
	.loc 2 2 16
	lea	edx, [rax+rax]
.LBE25:
.LBE24:
.LBE23:
.LBE22:
.LBB26:
.LBB21:
	.loc 1 6 16
	imul	ecx, eax
	cmp	rax, 4
	ja	.L8
	mov	edx, DWORD PTR [rsi+rax*4]
.L8:
.LBE21:
.LBE26:
	.loc 1 23 28 discriminator 2
	add	edx, ecx
	.loc 1 22 23 discriminator 1
	add	rax, 1
	.loc 1 23 15 discriminator 2
	add	ebx, edx
	.loc 1 22 23 discriminator 1
	cmp	rdi, rax
	jne	.L9
.L6:
.LBE27:
.LBB28:
.LBB29:
	.file 3 "/usr/include/x86_64-linux-gnu/bits/stdio2.h"
	.loc 3 86 23
	mov	edx, ebx
	lea	rsi, .LC0[rip]
	mov	edi, 2
	xor	eax, eax
	call	__printf_chk@PLT
.LBE29:
.LBE28:
	.loc 1 27 1
	mov	eax, ebx
	pop	rbx
	.cfi_remember_state
	.cfi_def_cfa_offset 8
	ret
.L10:
	.cfi_restore_state
	.loc 1 21 9
	xor	ebx, ebx
	jmp	.L6
	.cfi_endproc
.LFE35:
	.size	main, .-main
	.section	.rodata
	.align 16
	.type	CSWTCH.3, @object
	.size	CSWTCH.3, 20
CSWTCH.3:
	.long	11
	.long	23
	.long	37
	.long	41
	.long	53
	.text
.Letext0:
	.file 4 "/usr/include/x86_64-linux-gnu/bits/stdio2-decl.h"
